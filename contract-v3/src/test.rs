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
            SakoProtectedAssets,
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
    fn order(&self) -> SakoProtectedAssetsClient<'_> {
        SakoProtectedAssetsClient::new(&self.env, &self.id)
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
        SakoProtectedAssets,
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
    let c = SakoProtectedAssetsClient::new(&f.env, &id);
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
        SakoProtectedAssets,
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
    let c = SakoProtectedAssetsClient::new(&f.env, &id);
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

const U: i128 = 10_000_000;
const INITIAL_USDC: i64 = 10 * U as i64;

fn official_asset(issuer: xdr::AccountId) -> xdr::AlphaNum4 {
    xdr::AlphaNum4 {
        asset_code: xdr::AssetCode4(*b"USDC"),
        issuer,
    }
}

fn seed_credit_env(supplier_limit: Option<i64>) -> (Env, Address) {
    use xdr::WriteXdr;
    let config = EnvTestConfig {
        capture_snapshot_at_drop: false,
    };
    let base = Env::new_with_config(config.clone());
    let issuer = match xdr::ScAddress::from(usdc_issuer(&base)) {
        xdr::ScAddress::Account(issuer) => issuer,
        _ => panic!("the official USDC issuer is a classic Stellar account"),
    };
    let mut snapshot = base.to_ledger_snapshot();
    snapshot.network_id = TESTNET_NETWORK_ID;
    let credit = official_asset(issuer.clone());
    let accounts = [
        (classic(1), None, 0_i64, 0_u32),
        (classic(2), supplier_limit, 0, 0),
        (classic(3), Some(100 * U as i64), INITIAL_USDC, 0),
        (classic(4), Some(100 * U as i64), INITIAL_USDC, 0),
        (classic(5), None, 0, 0),
        (issuer.clone(), None, 0, 2), // Mock issuer settings permit testing trustline revocation.
    ];
    for (account, limit, holding, flags) in accounts {
        snapshot.ledger_entries.push((
            Box::new(xdr::LedgerKey::Account(xdr::LedgerKeyAccount {
                account_id: account.clone(),
            })),
            (
                Box::new(xdr::LedgerEntry {
                    data: xdr::LedgerEntryData::Account(xdr::AccountEntry {
                        account_id: account.clone(),
                        balance: START_BALANCE as i64,
                        flags,
                        home_domain: Default::default(),
                        inflation_dest: None,
                        num_sub_entries: u32::from(limit.is_some()),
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
        if let Some(limit) = limit {
            let asset = xdr::TrustLineAsset::CreditAlphanum4(credit.clone());
            snapshot.ledger_entries.push((
                Box::new(xdr::LedgerKey::Trustline(xdr::LedgerKeyTrustLine {
                    account_id: account.clone(),
                    asset: asset.clone(),
                })),
                (
                    Box::new(xdr::LedgerEntry {
                        data: xdr::LedgerEntryData::Trustline(xdr::TrustLineEntry {
                            account_id: account,
                            asset,
                            balance: holding,
                            limit,
                            flags: 1,
                            ext: xdr::TrustLineEntryExt::V0,
                        }),
                        last_modified_ledger_seq: 0,
                        ext: xdr::LedgerEntryExt::V0,
                    }),
                    None,
                ),
            ));
        }
    }
    let mut env = Env::from_ledger_snapshot(snapshot);
    env.set_config(config);
    env.ledger().set_timestamp(1);
    env.mock_all_auths();
    // Use the real host's built-in SAC for the official classic asset, not a fake token.
    let xdr = xdr::Asset::CreditAlphanum4(credit)
        .to_xdr(xdr::Limits::none())
        .unwrap();
    let sac = env
        .deployer()
        .with_stellar_asset(soroban_sdk::Bytes::from_slice(&env, &xdr))
        .deploy();
    assert_eq!(sac, usdc_token(&env)); // Independent ledger derivation cross-checks the constant.
    assert_eq!(token::Client::new(&env, &sac).decimals(), 7);
    (env, sac)
}

struct UsdcFixture {
    env: Env,
    id: Address,
    asset: Address,
    supplier: Address,
    a: Address,
    b: Address,
    terms: BytesN<32>,
}

impl UsdcFixture {
    fn new(supplier_limit: Option<i64>, target: i128) -> Self {
        let (env, asset) = seed_credit_env(supplier_limit);
        let supplier = address(&env, 2);
        let a = address(&env, 3);
        let b = address(&env, 4);
        let terms = BytesN::from_array(&env, &[7; 32]);
        let id = env.register(
            SakoProtectedAssets,
            (
                address(&env, 1),
                &supplier,
                &asset,
                target,
                FUNDING,
                FULFILLMENT,
                &terms,
            ),
        );
        Self {
            env,
            id,
            asset,
            supplier,
            a,
            b,
            terms,
        }
    }
    fn order(&self) -> SakoProtectedAssetsClient<'_> {
        SakoProtectedAssetsClient::new(&self.env, &self.id)
    }
    fn balance(&self, adr: &Address) -> i128 {
        token_client(&self.env, &self.asset).balance(adr)
    }
    fn accept(&self) {
        self.order().accept(&self.supplier, &self.terms);
    }
    fn declare(&self) {
        self.order()
            .declare_fulfillment(&self.supplier, &BytesN::from_array(&self.env, &[9; 32]));
    }
}

#[test]
fn official_usdc_pins_asset_and_pays_exact_fractional_total_once() {
    let target = 5 * U + 1;
    let f = UsdcFixture::new(Some(100 * U as i64), target);
    let c = f.order();
    assert_eq!(c.order().token, f.asset);
    f.accept();
    c.contribute(&f.a, &12_345_678);
    c.contribute(&f.a, &7_654_322);
    assert_eq!(c.contribution(&f.a), 2 * U);
    assert_eq!(
        c.try_contribute(&f.b, &(3 * U + 2)),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        c.try_contribute(&usdc_issuer(&f.env), &1),
        Err(Ok(Error::NotContributor))
    );
    c.contribute(&f.b, &(3 * U + 1));
    assert_eq!(c.status(), Status::Funded);
    assert_eq!(f.balance(&f.id), target);
    assert_eq!(f.balance(&f.supplier), 0);
    f.declare();
    c.approve(&f.a);
    assert_eq!(c.order().approval_weight, 2 * U);
    assert_eq!(f.balance(&f.supplier), 0);
    c.approve(&f.b);
    assert_eq!(c.status(), Status::Settled);
    assert_eq!(f.balance(&f.supplier), target);
    assert_eq!(f.balance(&f.id), 0);
    f.env.ledger().set_timestamp(FULFILLMENT);
    assert_eq!(c.try_refund(&f.a), Err(Ok(Error::WrongState)));
}

#[test]
fn underfunded_usdc_refunds_original_fractional_amounts_in_kind() {
    let f = UsdcFixture::new(Some(100 * U as i64), 7 * U);
    let c = f.order();
    f.accept();
    c.contribute(&f.a, &12_345_678);
    c.contribute(&f.b, &2_345_678);
    assert_eq!(c.try_refund(&f.a), Err(Ok(Error::WrongState)));
    f.env.ledger().set_timestamp(FUNDING);
    assert_eq!(c.refund(&f.a), 12_345_678);
    assert_eq!(c.refund(&f.b), 2_345_678);
    assert_eq!(c.try_refund(&f.b), Err(Ok(Error::NotContributor)));
    assert_eq!(c.order().refunded, 14_691_356);
    assert_eq!(f.balance(&f.a), INITIAL_USDC as i128);
    assert_eq!(f.balance(&f.b), INITIAL_USDC as i128);
    assert_eq!(f.balance(&f.id), 0);
}

#[test]
fn supplier_with_no_usdc_trustline_cannot_open_collection() {
    let f = UsdcFixture::new(None, 5 * U);
    let c = f.order();
    assert_eq!(
        c.try_accept(&f.supplier, &f.terms),
        Err(Ok(Error::SupplierAssetUnavailable))
    );
    assert_eq!(c.status(), Status::AwaitingAcceptance);
    assert_eq!(c.try_contribute(&f.a, &U), Err(Ok(Error::WrongState)));
    assert_eq!(f.balance(&f.id), 0);
}

#[test]
fn failed_usdc_deposit_does_not_write_a_balance() {
    let f = UsdcFixture::new(Some(100 * U as i64), 20 * U);
    let c = f.order();
    f.accept();
    assert!(c.try_contribute(&f.a, &(INITIAL_USDC as i128 + 1)).is_err());
    assert_eq!(c.order().funded, 0);
    assert_eq!(c.participant(&f.a).is_none(), true);
    assert_eq!(f.balance(&f.id), 0);
    assert_eq!(f.balance(&f.a), INITIAL_USDC as i128);
}

#[test]
fn insufficient_supplier_usdc_capacity_rolls_back_payout_and_timeout_refunds() {
    let f = UsdcFixture::new(Some(U as i64), 5 * U);
    let c = f.order();
    f.accept();
    c.contribute(&f.a, &(3 * U));
    c.contribute(&f.b, &(2 * U));
    f.declare();
    assert!(c.try_approve(&f.a).is_err());
    assert!(!c.approved(&f.a));
    assert_eq!(c.order().approval_weight, 0);
    assert_eq!(c.status(), Status::Fulfilled);
    assert_eq!(f.balance(&f.id), 5 * U);
    assert_eq!(f.balance(&f.supplier), 0);
    f.env.ledger().set_timestamp(FULFILLMENT);
    assert_eq!(c.refund(&f.a), 3 * U);
    assert_eq!(c.refund(&f.b), 2 * U);
    assert_eq!(f.balance(&f.id), 0);
}

#[test]
fn failed_credit_refund_retains_the_claim_for_retry() {
    let f = UsdcFixture::new(Some(100 * U as i64), 5 * U);
    let c = f.order();
    f.accept();
    c.contribute(&f.a, &U);
    let admin = token::StellarAssetClient::new(&f.env, &f.asset);
    admin.set_authorized(&f.a, &false);
    f.env.ledger().set_timestamp(FUNDING);
    assert!(c.try_refund(&f.a).is_err());
    assert!(!c.participant(&f.a).unwrap().refunded);
    assert_eq!(c.order().refunded, 0);
    assert_eq!(f.balance(&f.id), U);
    admin.set_authorized(&f.a, &true);
    assert_eq!(c.refund(&f.a), U);
    assert_eq!(f.balance(&f.a), INITIAL_USDC as i128);
}

#[test]
fn unrelated_asset_and_other_stellar_network_are_rejected() {
    let (env, usdc) = seed_credit_env(Some(100 * U as i64));
    let other = Address::from_string(&String::from_str(
        &env,
        "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    ));
    assert!(supported_asset(&env, &usdc));
    assert!(supported_asset(&env, &native_token(&env)));
    assert!(!supported_asset(&env, &other));
    let spoof_classic_id = address(&env, 1);
    let unrelated = env
        .register_stellar_asset_contract_v2(spoof_classic_id)
        .address();
    assert!(!supported_asset(&env, &unrelated));
    env.ledger().with_mut(|ledger| ledger.network_id = [99; 32]);
    assert!(!supported_asset(&env, &usdc));
    assert!(!supported_asset(&env, &native_token(&env)));
}

/// The exact deployed V3 WASM runs in the local Soroban host. Only the fixture
/// TTL is rehydrated; the network and its RestoreFootprint operation are not used.
#[test]
#[ignore = "requires SAKO_RECOVERY_WASM pointing to the exact deployed V3 WASM"]
fn expired_participant_snapshot_preserves_official_usdc_refund() {
    use soroban_sdk::{IntoVal, Val};
    let path = std::env::var("SAKO_RECOVERY_WASM").expect("set SAKO_RECOVERY_WASM");
    let wasm = std::fs::read(path).unwrap();
    let (env, asset) = seed_credit_env(Some(100 * U as i64));
    let supplier = address(&env, 2);
    let member = address(&env, 3);
    let terms = BytesN::from_array(&env, &[7; 32]);
    let digest: BytesN<32> = env
        .crypto()
        .sha256(&soroban_sdk::Bytes::from_slice(&env, &wasm))
        .into();
    assert_eq!(digest.to_array(), [
        0xe7, 0xdf, 0xa1, 0x9c, 0xf5, 0x9d, 0x8e, 0x3c, 0xbc, 0xe7, 0x4e, 0x11, 0xc2, 0x6b,
        0xbb, 0xac, 0xe5, 0x23, 0xe3, 0x25, 0x58, 0x1c, 0x5e, 0xd7, 0x9a, 0x96, 0x1a, 0x51,
        0x1e, 0xf6, 0x25, 0xc4,
    ]);
    env.mock_all_auths_allowing_non_root_auth();
    let id = env.register(
        wasm.as_slice(),
        (&address(&env, 1), &supplier, &asset, 2 * U, FUNDING, FULFILLMENT, &terms),
    );
    let c = SakoProtectedAssetsClient::new(&env, &id);
    c.accept(&supplier, &terms);
    let deposit = U + 23;
    c.contribute(&member, &deposit);
    assert_eq!(c.participant(&member).unwrap().deposited, deposit);

    let ledger = env.ledger().sequence();
    let participant_key: Val = Key::Participant(member.clone()).into_val(&env);
    let participant_key = xdr::ScVal::try_from_val(&env, &participant_key).unwrap();
    let id_val: Val = id.clone().into_val(&env);
    let id_xdr = xdr::ScVal::try_from_val(&env, &id_val).unwrap();
    let mut snapshot = env.to_ledger_snapshot();
    let mut matches = std::vec::Vec::new();
    for (index, (key, (_, ttl))) in snapshot.ledger_entries.iter_mut().enumerate() {
        if matches!(&**key, xdr::LedgerKey::ContractData(entry) if entry.key == participant_key) {
            assert!(ttl.is_some());
            *ttl = Some(ledger + 2);
            matches.push(index);
        }
    }
    assert_eq!(matches.len(), 1);
    let open_snapshot = |snap| {
        let mut env = Env::from_ledger_snapshot(snap);
        env.set_config(EnvTestConfig { capture_snapshot_at_drop: false });
        env.ledger().set_sequence_number(ledger + 3);
        env.ledger().set_timestamp(FUNDING);
        env.mock_all_auths_allowing_non_root_auth();
        env
    };
    let expired = open_snapshot(snapshot.clone());
    let expired_id = Address::try_from_val(&expired, &id_xdr).unwrap();
    let expired_c = SakoProtectedAssetsClient::new(&expired, &expired_id);
    assert_eq!(expired_c.status(), Status::Refundable);
    assert!(matches!(expired_c.try_participant(&address(&expired, 4)), Ok(Ok(None))));
    let archived = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        expired_c.try_participant(&address(&expired, 3))
    }))
    .expect_err("the local host must reject expired persistent data");
    let diagnostic = archived
        .downcast_ref::<std::string::String>()
        .map(|s| s.as_str())
        .or_else(|| archived.downcast_ref::<&str>().copied())
        .unwrap_or_default();
    assert!(diagnostic.contains("has been archived"), "{diagnostic}");

    // The fixture emulates restored metadata, not a network restoration.
    snapshot.ledger_entries[matches[0]].1 .1 = Some(ledger + 30);
    let restored = open_snapshot(snapshot);
    let restored_id = Address::try_from_val(&restored, &id_xdr).unwrap();
    let restored_c = SakoProtectedAssetsClient::new(&restored, &restored_id);
    let buyer = address(&restored, 3);
    let named_supplier = address(&restored, 2);
    let client = token_client(&restored, &usdc_token(&restored));
    let member_record = restored_c.participant(&buyer).unwrap();
    assert_eq!(member_record.deposited, deposit);
    assert!(!member_record.refunded);
    assert!(!member_record.approved);
    assert_eq!(restored_c.status(), Status::Refundable);
    assert_eq!(restored_c.order().funded, deposit);
    assert_eq!(client.balance(&restored_id), deposit);
    assert_eq!(client.balance(&named_supplier), 0);
    assert_eq!(restored_c.refund(&buyer), deposit);
    assert_eq!(restored_c.try_refund(&buyer), Err(Ok(Error::NotContributor)));
    assert_eq!(restored_c.order().refunded, deposit);
    assert_eq!(client.balance(&restored_id), 0);
    assert_eq!(client.balance(&buyer), INITIAL_USDC as i128);
    assert_eq!(client.balance(&named_supplier), 0);
}
