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
            SakoProtected,
            (
                &organizer,
                &supplier,
                native_token(&env),
                100_i128,
                FUNDING,
                FULFILLMENT,
                &terms,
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
    fn order(&self) -> SakoProtectedClient<'_> {
        SakoProtectedClient::new(&self.env, &self.id)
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
        SakoProtected,
        (
            &f.organizer,
            &f.supplier,
            native_token(&f.env),
            101_i128,
            FUNDING,
            FULFILLMENT,
            &f.terms,
        ),
    );
    let c = SakoProtectedClient::new(&f.env, &id);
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
        SakoProtected,
        (
            &f.organizer,
            &f.supplier,
            native_token(&f.env),
            START_BALANCE * 2,
            FUNDING,
            FULFILLMENT,
            &f.terms,
        ),
    );
    let c = SakoProtectedClient::new(&f.env, &id);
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

/// Runs the audited, deployed WASM in Soroban's local host. The final snapshot
/// emulates restored TTL metadata; this is neither a broadcast nor a fee test.
#[test]
#[ignore = "requires SAKO_RECOVERY_WASM pointing to the exact deployed V2 WASM"]
fn expired_participant_snapshot_is_distinct_from_absence_and_keeps_the_same_value() {
    use soroban_sdk::{IntoVal, Val};
    let path = std::env::var("SAKO_RECOVERY_WASM").expect("set SAKO_RECOVERY_WASM");
    let wasm = std::fs::read(path).unwrap();
    let env = ledger_fixture(START_BALANCE as i64);
    let organizer = address(&env, 1);
    let supplier = address(&env, 2);
    let member = address(&env, 3);
    let never_contributed = address(&env, 4);
    let token = native_token(&env);
    let terms = BytesN::from_array(&env, &[7; 32]);
    let wasm_digest: BytesN<32> = env
        .crypto()
        .sha256(&soroban_sdk::Bytes::from_slice(&env, &wasm))
        .into();
    assert_eq!(
        wasm_digest.to_array(),
        [
            0x72, 0x8c, 0x1b, 0x82, 0xd3, 0x7f, 0x9e, 0x12, 0x9d, 0x29, 0x9e, 0x35, 0x69, 0x02,
            0x57, 0xc2, 0x66, 0xd8, 0xfa, 0x25, 0xe9, 0x12, 0xb8, 0xf8, 0x33, 0x48, 0xf0, 0x3e,
            0xd2, 0x4b, 0xe2, 0x76,
        ]
    );
    env.mock_all_auths_allowing_non_root_auth();
    let id = env.register(
        wasm.as_slice(),
        (
            &organizer,
            &supplier,
            &token,
            100_i128,
            FUNDING,
            FULFILLMENT,
            &terms,
        ),
    );
    let order = SakoProtectedClient::new(&env, &id);
    order.accept(&supplier, &terms);
    order.contribute(&member, &41);
    let recorded = order.participant(&member).unwrap();
    assert_eq!(recorded.deposited, 41);
    assert!(!recorded.refunded);
    assert!(order.participant(&never_contributed).is_none());

    let ledger_no = env.ledger().sequence();
    let participant_key: Val = Key::Participant(member.clone()).into_val(&env);
    let participant_key = xdr::ScVal::try_from_val(&env, &participant_key).unwrap();
    let mut snap = env.to_ledger_snapshot();
    let mut matched = std::vec::Vec::new();
    for (index, (k, (_, ttl))) in snap.ledger_entries.iter_mut().enumerate() {
        if matches!(&**k, xdr::LedgerKey::ContractData(data) if data.key == participant_key) {
            assert!(ttl.is_some());
            *ttl = Some(ledger_no + 2);
            matched.push(index);
        }
    }
    assert_eq!(matched.len(), 1);
    let mut read_expired = Env::from_ledger_snapshot(snap.clone());
    read_expired.set_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    read_expired.ledger().set_sequence_number(ledger_no + 3);
    let id_expired = address_from_other_env(&read_expired, &env, &id);
    let member_expired = address(&read_expired, 3);
    let client_expired = SakoProtectedClient::new(&read_expired, &id_expired);
    assert_eq!(client_expired.order().funded, 41);
    assert!(matches!(
        client_expired.try_participant(&address(&read_expired, 4)),
        Ok(Ok(None))
    ));
    let archive = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        client_expired.try_participant(&member_expired)
    }))
    .expect_err("SDK 22's test host must reject expired persistent data");
    let diagnostic = archive
        .downcast_ref::<std::string::String>()
        .map(|s| s.as_str())
        .or_else(|| archive.downcast_ref::<&str>().copied())
        .unwrap_or_default();
    assert!(
        diagnostic.contains("has been archived"),
        "unexpected host diagnostic: {diagnostic}"
    );
    std::println!(
        "Host rejected expired participant storage while the never-recorded lookup succeeded."
    );

    // Rehydrate the *same* snapshot value with a live TTL. The actual
    // RestoreFootprint operation/fees must be verified at the network layer.
    snap.ledger_entries[matched[0]].1 .1 = Some(ledger_no + 30);
    let mut read_restored = Env::from_ledger_snapshot(snap);
    read_restored.set_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    read_restored.ledger().set_sequence_number(ledger_no + 3);
    let id_restored = address_from_other_env(&read_restored, &env, &id);
    let client_restored = SakoProtectedClient::new(&read_restored, &id_restored);
    let recovered = client_restored
        .participant(&address(&read_restored, 3))
        .unwrap();
    assert_eq!(recovered.deposited, recorded.deposited);
    assert_eq!(recovered.approved, recorded.approved);
    assert_eq!(recovered.refunded, recorded.refunded);
    assert_eq!(client_restored.order().funded, 41);
}

fn address_from_other_env(target: &Env, source: &Env, a: &Address) -> Address {
    use soroban_sdk::{IntoVal, Val};
    let val: Val = a.clone().into_val(source);
    Address::try_from_val(target, &xdr::ScVal::try_from_val(source, &val).unwrap()).unwrap()
}

#[test]
fn competing_last_installments_never_charge_the_loser_in_either_apply_order() {
    for reverse in [false, true] {
        let f = Fixture::new();
        let c = f.order();
        f.accept();
        c.contribute(&f.outsider, &97);
        let (winner, loser) = if reverse { (&f.b, &f.a) } else { (&f.a, &f.b) };
        // Transactions claiming the same last three units are applied serially.
        // Test both possible ledger ordering outcomes, not concurrent execution.
        c.contribute(winner, &3);
        assert_eq!(c.try_contribute(loser, &3), Err(Ok(Error::WrongState)));
        assert_eq!(c.status(), Status::Funded);
        assert_eq!(c.order().funded, 100);
        assert_eq!(c.contribution(winner), 3);
        assert!(c.participant(loser).is_none());
        assert_eq!(f.balance(winner), START_BALANCE - 3);
        assert_eq!(f.balance(loser), START_BALANCE);
        assert_eq!(f.balance(&f.supplier), START_BALANCE);
        assert_eq!(f.held(), 100);
    }
}
