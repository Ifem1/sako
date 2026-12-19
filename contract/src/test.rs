use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};

#[test]
fn group_purchase_and_expired_order() {
    let env = Env::default();
    env.mock_all_auths();
    let supplier = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    let admin = Address::generate(&env);
    let asset = env.register_stellar_asset_contract_v2(admin).address();
    let issuer = token::StellarAssetClient::new(&env, &asset);
    let token = token::Client::new(&env, &asset);
    issuer.mint(&alice, &100);
    issuer.mint(&bob, &100);
    let manifest = BytesN::from_array(&env, &[7;32]);
    let create = || env.register(Sako, (&supplier, &asset, &manifest, 100_i128, 60_u64));
    let funded = create();
    let order = SakoClient::new(&env, &funded);
    order.contribute(&alice, &35);
    assert_eq!(token.balance(&supplier), 0);
    assert!(order.try_contribute(&bob, &66).is_err());
    order.contribute(&bob, &65);
    assert!(order.order().paid);
    assert_eq!(token.balance(&supplier), 100);
    assert_eq!(token.balance(&funded), 0);
    let expired = create();
    let order = SakoClient::new(&env, &expired);
    order.contribute(&alice, &20);
    assert!(order.try_refund(&alice).is_err());
    env.ledger().set_timestamp(60);
    assert!(order.try_contribute(&bob, &1).is_err());
    assert!(order.try_refund(&bob).is_err());
    env.set_auths(&[]);
    assert!(order.try_refund(&alice).is_err());
    env.mock_all_auths();
    order.refund(&alice);
    assert_eq!(token.balance(&alice), 65);
    assert_eq!(token.balance(&expired), 0);
    assert_eq!(order.order().raised, 0);
    assert!(order.try_refund(&alice).is_err());
}
