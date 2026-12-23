extern crate std;

use self::std::boxed::Box;
use super::*;
use soroban_sdk::{
    testutils::{
        storage::{Instance, Persistent},
        EnvTestConfig, Ledger,
    },
    xdr, TryFromVal,
};

const FUNDING: u64 = 120;
const FULFILLMENT: u64 = 240;
const START_BALANCE: i128 = 100_000_000;

fn classic(id: u8) -> xdr::AccountId {
    xdr::AccountId(xdr::PublicKey::PublicKeyTypeEd25519(xdr::Uint256([id; 32])))
}

fn address(env: &Env, id: u8) -> Address {
    Address::try_from_val(env, &xdr::ScAddress::Account(classic(id))).unwrap()
}

fn ledger_fixture(supplier_balance: i64) -> Env {
    let config = EnvTestConfig {
        capture_snapshot_at_drop: false,
    };
    let mut snapshot = Env::new_with_config(config.clone()).to_ledger_snapshot();
    snapshot.network_id = TESTNET_NETWORK_ID;
    for id in 1..=5 {
        let account = classic(id);
        snapshot.ledger_entries.push((
            Box::new(xdr::LedgerKey::Account(xdr::LedgerKeyAccount {
                account_id: account.clone(),
            })),
            (
                Box::new(xdr::LedgerEntry {
                    data: xdr::LedgerEntryData::Account(xdr::AccountEntry {
                        account_id: account,
                        balance: if id == 2 {
                            supplier_balance
                        } else {
                            START_BALANCE as i64
                        },
                        flags: 0,
                        home_domain: Default::default(),
                        inflation_dest: None,
                        num_sub_entries: 0,
                        seq_num: xdr::SequenceNumber(0),
                        thresholds: xdr::Thresholds([1; 4]),
                        signers: Default::default(),
                        ext: xdr::AccountEntryExt::V0,
                    }),
                    last_modified_ledger_seq: 0,
                    ext: xdr::LedgerEntryExt::V0,
                }),
                None,
            ),
        ));
    }
    let mut env = Env::from_ledger_snapshot(snapshot);
    env.set_config(config);
    env.ledger().set_timestamp(1);
    env.mock_all_auths();
    let sac = env
        .deployer()
        .with_stellar_asset(bytes!(&env, [0, 0, 0, 0]))
        .deploy();
    assert_eq!(sac, native_token(&env));
    env
}

struct Fixture {
    env: Env,
    id: Address,
    organizer: Address,
    supplier: Address,
    a: Address,
    b: Address,
    outsider: Address,
    terms: BytesN<32>,
}

impl Fixture {
    fn new() -> Self {
        Self::with_supplier_balance(START_BALANCE as i64)
    }

    fn with_supplier_balance(supplier_balance: i64) -> Self {
        let env = ledger_fixture(supplier_balance);
        let organizer = address(&env, 1);
        let supplier = address(&env, 2);
        let a = address(&env, 3);
        let b = address(&env, 4);
        let outsider = address(&env, 5);
        let terms = BytesN::from_array(&env, &[7; 32]);
        let id = env.register(
            SakoProtectedPolicy,
            (
                &organizer,
                &supplier,
                native_token(&env),
                100_i128,
                FUNDING,
                FULFILLMENT,
                &terms,
                0_u32,
            ),
        );
        Self {
            env,
            id,
            organizer,
            supplier,
            a,
            b,
            outsider,
            terms,
        }
    }
    fn order(&self) -> SakoProtectedPolicyClient<'_> {
        SakoProtectedPolicyClient::new(&self.env, &self.id)
    }
    fn balance(&self, owner: &Address) -> i128 {
        token_client(&self.env, &native_token(&self.env)).balance(owner)
    }
    fn held(&self) -> i128 {
        self.balance(&self.id)
    }
    fn accept(&self) {
        self.order().accept(&self.supplier, &self.terms)
    }
    fn fully_fund(&self, a: i128) {
        self.accept();
        let order = self.order();
        order.contribute(&self.a, &a);
        order.contribute(&self.b, &(100 - a));
    }
    fn fulfill(&self) {
        self.order()
            .declare_fulfillment(&self.supplier, &BytesN::from_array(&self.env, &[9; 32]));
    }
}

#[test]
fn only_the_named_supplier_can_accept_exact_terms() {
    let f = Fixture::new();
    let c = f.order();
    assert_eq!(c.status(), Status::AwaitingAcceptance);
    assert_eq!(c.try_contribute(&f.a, &1), Err(Ok(Error::WrongState)));
    assert_eq!(
        c.try_accept(&f.organizer, &f.terms),
        Err(Ok(Error::WrongSupplier))
    );
    assert_eq!(
        c.try_accept(&f.supplier, &BytesN::from_array(&f.env, &[8; 32])),
        Err(Ok(Error::WrongTerms))
    );
    f.env.set_auths(&[]);
    assert!(c.try_accept(&f.supplier, &f.terms).is_err());
    f.env.mock_all_auths();
    f.accept();
    assert_eq!(c.status(), Status::Collecting);
    assert_eq!(
        c.try_accept(&f.supplier, &f.terms),
        Err(Ok(Error::WrongState))
    );
    assert_eq!(c.order().terms_hash, f.terms);
    assert_eq!(c.order().supplier, f.supplier);
}

#[test]
fn unequal_installments_stay_in_escrow_until_buyers_approve() {
    let f = Fixture::new();
    let c = f.order();
    f.accept();
    c.contribute(&f.a, &17);
    c.contribute(&f.a, &20);
    assert_eq!(c.contribution(&f.a), 37);
    assert_eq!(c.try_contribute(&f.b, &64), Err(Ok(Error::InvalidAmount)));
    assert_eq!(
        c.try_contribute(&f.supplier, &1),
        Err(Ok(Error::NotContributor))
    );
    c.contribute(&f.b, &63);
    assert_eq!(c.status(), Status::Funded);
    assert_eq!(f.held(), 100);
    assert_eq!(f.balance(&f.supplier), START_BALANCE);
    assert_eq!(c.try_contribute(&f.b, &1), Err(Ok(Error::WrongState)));
    assert_eq!(c.try_approve(&f.b), Err(Ok(Error::WrongState)));
    f.fulfill();
    assert_eq!(c.status(), Status::Fulfilled);
    c.approve(&f.a);
    assert_eq!(c.order().approval_weight, 37);
    assert_eq!(c.try_approve(&f.a), Err(Ok(Error::AlreadyApproved)));
    assert_eq!(c.try_approve(&f.organizer), Err(Ok(Error::NotContributor)));
    assert_eq!(c.try_approve(&f.supplier), Err(Ok(Error::NotContributor)));
    c.approve(&f.b);
    assert_eq!(c.status(), Status::Settled);
    assert_eq!(c.order().refunded, 0);
    assert_eq!(f.balance(&f.supplier), START_BALANCE + 100);
    assert_eq!(f.held(), 0);
    f.env.ledger().set_timestamp(FULFILLMENT + 1);
    assert_eq!(c.try_refund(&f.a), Err(Ok(Error::WrongState)));
    assert_eq!(c.try_approve(&f.b), Err(Ok(Error::WrongState)));
}

#[test]
fn exactly_half_never_settles_and_fully_funded_timeout_refunds_both() {
    let f = Fixture::new();
    let c = f.order();
    f.fully_fund(50);
    f.fulfill();
    c.approve(&f.a);
    assert_eq!(c.status(), Status::Fulfilled);
    assert_eq!(c.order().approval_weight, 50);
    assert_eq!(c.try_refund(&f.a), Err(Ok(Error::WrongState)));
    f.env.ledger().set_timestamp(FULFILLMENT);
    assert_eq!(c.try_approve(&f.b), Err(Ok(Error::WrongState)));
    assert_eq!(c.status(), Status::Refundable);
    f.env.set_auths(&[]);
    assert!(c.try_refund(&f.a).is_err());
    f.env.mock_all_auths();
    assert_eq!(c.refund(&f.a), 50);
    assert_eq!(c.try_refund(&f.a), Err(Ok(Error::NotContributor)));
    assert_eq!(c.try_refund(&f.outsider), Err(Ok(Error::NotContributor)));
    assert_eq!(c.refund(&f.b), 50);
    assert_eq!(c.order().refunded, 100);
    assert_eq!(c.order().funded, 100);
    assert_eq!(c.participant(&f.a).unwrap().deposited, 50);
    assert_eq!(c.contribution(&f.a), 0);
    assert_eq!(f.balance(&f.a), START_BALANCE);
    assert_eq!(f.balance(&f.b), START_BALANCE);
    assert_eq!(f.balance(&f.supplier), START_BALANCE);
    assert_eq!(f.held(), 0);
}

#[test]
fn funding_deadline_is_exclusive_and_shortfall_is_refundable() {
    let f = Fixture::new();
    let c = f.order();
    f.accept();
    f.env.ledger().set_timestamp(FUNDING - 1);
    c.contribute(&f.a, &1);
    c.contribute(&f.a, &20);
    c.contribute(&f.b, &15);
    f.env.ledger().set_timestamp(FUNDING);
    assert_eq!(c.status(), Status::Refundable);
    assert_eq!(c.try_contribute(&f.b, &64), Err(Ok(Error::WrongState)));
    assert_eq!(c.refund(&f.b), 15);
    assert_eq!(f.held(), 21);
    assert_eq!(c.refund(&f.a), 21);
    assert_eq!(c.order().refunded, c.order().funded);
    assert_eq!(f.held(), 0);
}

#[test]
fn full_funding_without_declaration_can_be_recovered() {
    let f = Fixture::new();
    let c = f.order();
    f.fully_fund(20);
    f.env.ledger().set_timestamp(FUNDING);
    assert_eq!(c.status(), Status::Funded);
    assert_eq!(c.try_refund(&f.b), Err(Ok(Error::WrongState)));
    f.env.ledger().set_timestamp(FULFILLMENT);
    assert_eq!(
        c.try_declare_fulfillment(&f.supplier, &BytesN::from_array(&f.env, &[5; 32])),
        Err(Ok(Error::WrongState))
    );
    assert_eq!(c.refund(&f.b), 80);
    assert_eq!(c.refund(&f.a), 20);
    assert_eq!(f.held(), 0);
}

#[test]
fn declaration_is_immutable_and_approval_needs_a_contributor_signature() {
    let f = Fixture::new();
    let c = f.order();
    f.fully_fund(60);
    let evidence = BytesN::from_array(&f.env, &[5; 32]);
    assert_eq!(
        c.try_declare_fulfillment(&f.outsider, &evidence),
        Err(Ok(Error::WrongSupplier))
    );
    assert_eq!(
        c.try_declare_fulfillment(&f.supplier, &BytesN::from_array(&f.env, &[0; 32])),
        Err(Ok(Error::InvalidEvidence))
    );
    f.env.set_auths(&[]);
    assert!(c.try_declare_fulfillment(&f.supplier, &evidence).is_err());
    f.env.mock_all_auths();
    c.declare_fulfillment(&f.supplier, &evidence);
    assert_eq!(c.order().fulfillment_hash, Some(evidence.clone()));
    assert_eq!(
        c.try_declare_fulfillment(&f.supplier, &evidence),
        Err(Ok(Error::WrongState))
    );
    f.env.set_auths(&[]);
    assert!(c.try_approve(&f.a).is_err());
    assert_eq!(c.order().approval_weight, 0);
    f.env.mock_all_auths();
    c.approve(&f.a);
    assert_eq!(c.status(), Status::Settled);
}

#[test]
fn half_of_odd_target_requires_the_next_whole_unit() {
    let f = Fixture::new();
    let id = f.env.register(
        SakoProtectedPolicy,
        (
            &f.organizer,
            &f.supplier,
            native_token(&f.env),
            101_i128,
            FUNDING,
            FULFILLMENT,
            &f.terms,
            0_u32,
        ),
    );
    let c = SakoProtectedPolicyClient::new(&f.env, &id);
    c.accept(&f.supplier, &f.terms);
    c.contribute(&f.a, &50);
    c.contribute(&f.b, &51);
    c.declare_fulfillment(&f.supplier, &BytesN::from_array(&f.env, &[9; 32]));
    c.approve(&f.a);
    assert_eq!(c.status(), Status::Fulfilled);
    c.approve(&f.b);
    assert_eq!(f.balance(&f.supplier), START_BALANCE + 101);
    assert_eq!(c.status(), Status::Settled);
}

#[test]
fn failed_native_transfer_does_not_count_a_contribution() {
    let f = Fixture::new();
    let id = f.env.register(
        SakoProtectedPolicy,
        (
            &f.organizer,
            &f.supplier,
            native_token(&f.env),
            START_BALANCE * 2,
            FUNDING,
            FULFILLMENT,
            &f.terms,
            0_u32,
        ),
    );
    let c = SakoProtectedPolicyClient::new(&f.env, &id);
    c.accept(&f.supplier, &f.terms);
    assert!(c.try_contribute(&f.a, &(START_BALANCE + 1)).is_err());
    assert_eq!(c.order().funded, 0);
    assert_eq!(c.contribution(&f.a), 0);
    assert_eq!(f.balance(&id), 0);
    assert_eq!(f.balance(&f.a), START_BALANCE);
}

#[test]
fn maintenance_extends_instance_and_touched_record_without_signing() {
    let f = Fixture::new();
    let c = f.order();
    f.accept();
    c.contribute(&f.a, &1);
    let initial = f.env.as_contract(&f.id, || {
        (
            f.env.storage().instance().get_ttl(),
            f.env
                .storage()
                .persistent()
                .get_ttl(&Key::Participant(f.a.clone())),
        )
    });
    assert!(initial.0 > 0 && initial.1 > 0);
    let seq = f.env.ledger().sequence();
    let advanced = initial.0.min(initial.1) / 2 + 1;
    f.env.ledger().set_sequence_number(seq + advanced);
    f.env.set_auths(&[]);
    c.maintain(&Some(f.a.clone()));
    let extended = f.env.as_contract(&f.id, || {
        (
            f.env.storage().instance().get_ttl(),
            f.env
                .storage()
                .persistent()
                .get_ttl(&Key::Participant(f.a.clone())),
        )
    });
    assert!(extended.0 > initial.0 - advanced && extended.1 > initial.1 - advanced);
    assert_eq!(c.contribution(&f.a), 1);
}

#[test]
fn failed_payout_does_not_record_approval_and_still_allows_timeout_refunds() {
    let f = Fixture::with_supplier_balance(i64::MAX);
    let c = f.order();
    f.fully_fund(75);
    f.fulfill();
    assert!(c.try_approve(&f.a).is_err());
    assert_eq!(c.status(), Status::Fulfilled);
    assert_eq!(c.order().approval_weight, 0);
    assert!(!c.approved(&f.a));
    assert_eq!(f.held(), 100);
    f.env.ledger().set_timestamp(FULFILLMENT);
    assert_eq!(c.refund(&f.a), 75);
    assert_eq!(c.refund(&f.b), 25);
    assert_eq!(f.held(), 0);
}


fn setup_policy(f: &Fixture, target: i128, policy: u32) -> Address {
    f.env.register(SakoProtectedPolicy, (&f.organizer, &f.supplier,
        native_token(&f.env), target, FUNDING, FULFILLMENT, &f.terms, policy))
}

#[test]
fn selected_policy_thresholds_are_exact_and_immutable() {
    for (policy, target, needed) in [(0,101,51), (1,101,68), (2,101,101),
        (0,1,1), (1,1,1), (2,1,1), (1,3,2), (1,4,3), (1,5,4)] {
        assert_eq!(approval_threshold(target,policy),needed);
    }
    for (policy, exact) in [(0,51),(1,68),(2,101)] {
        for amount in [exact-1,exact] {
            let f=Fixture::new();
            let id=setup_policy(&f,101,policy);
            let c=SakoProtectedPolicyClient::new(&f.env,&id);
            assert_eq!(c.order().policy,policy);
            c.accept(&f.supplier,&f.terms);
            c.contribute(&f.a,&amount);
            if amount<101 { c.contribute(&f.b,&(101-amount)); }
            assert_eq!(f.balance(&id),101);
            c.declare_fulfillment(&f.supplier,&BytesN::from_array(&f.env,&[9;32]));
            assert!(c.try_approve(&f.outsider).is_err());
            assert!(c.try_approve(&f.supplier).is_err());
            c.approve(&f.a);
            assert_eq!(c.order().policy,policy);
            if amount<exact {
                assert_eq!(c.status(),Status::Fulfilled);
                assert_eq!(f.balance(&id),101);
                assert!(c.try_approve(&f.a).is_err());
                c.approve(&f.b);
            }
            assert_eq!(c.status(),Status::Settled);
            assert_eq!(f.balance(&id),0);
            assert_eq!(f.balance(&f.supplier),START_BALANCE+101);
            assert_eq!(c.order().policy,policy);
        }
    }
}
#[test]
fn higher_threshold_can_timeout_even_after_majority_approval() {
    for policy in [1,2] {
        let f=Fixture::new();
        let id=setup_policy(&f,101,policy);
        let c=SakoProtectedPolicyClient::new(&f.env,&id);
        c.accept(&f.supplier,&f.terms);
        c.contribute(&f.a,&60);
        c.contribute(&f.b,&41);
        c.declare_fulfillment(&f.supplier,&BytesN::from_array(&f.env,&[9;32]));
        c.approve(&f.a);
        assert_eq!(c.status(),Status::Fulfilled);
        assert_eq!(f.balance(&id),101);
        f.env.ledger().set_timestamp(FULFILLMENT);
        assert_eq!(c.status(),Status::Refundable);
        assert!(c.try_approve(&f.b).is_err());
        assert_eq!(c.refund(&f.a),60);
        assert!(c.try_refund(&f.a).is_err());
        assert_eq!(c.refund(&f.b),41);
        assert_eq!(f.balance(&id),0);
        assert_eq!(f.balance(&f.supplier),START_BALANCE);
        assert_eq!(c.order().policy,policy);
    }
}
#[test]
#[should_panic(expected = "HostError")]
fn invalid_policy_is_rejected() {
    let f=Fixture::new();
    let _invalid=f.env.register(SakoProtectedPolicy, (&f.organizer,&f.supplier,native_token(&f.env),101_i128,FUNDING,FULFILLMENT,&f.terms,3_u32));
}

#[test]
fn native_asset_and_testnet_only() {
    let f=Fixture::new();
    assert!(supported_asset(&f.env,&native_token(&f.env)));
    let unrelated=f.env.register_stellar_asset_contract_v2(f.organizer.clone()).address();
    assert!(!supported_asset(&f.env,&unrelated));
    f.env.ledger().with_mut(|ledger| ledger.network_id=[99;32]);
    assert!(!supported_asset(&f.env,&native_token(&f.env)));
}
