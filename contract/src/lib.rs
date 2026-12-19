#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, token, Address, BytesN, Env};

#[contracttype]
#[derive(Clone)]
pub struct Order {
    pub supplier: Address,
    pub asset: Address,
    pub manifest: BytesN<32>,
    pub target: i128,
    pub deadline: u64,
    pub raised: i128,
    pub paid: bool,
}
#[contracttype]
enum Key { Order, Contribution(Address) }

#[contract]
pub struct Sako;

#[contractimpl]
impl Sako {
    // Each contract instance is one immutable order. Manifest hashes pin the item list.
    pub fn __constructor(env: Env, supplier: Address, asset: Address, manifest: BytesN<32>, target: i128, deadline: u64) {
        assert!(target > 0 && deadline > env.ledger().timestamp(), "invalid terms");
        env.storage().instance().set(&Key::Order, &Order { supplier, asset, manifest, target, deadline, raised: 0, paid: false });
    }

    pub fn order(env: Env) -> Order {
        env.storage().instance().get(&Key::Order).unwrap()
    }
    pub fn contribution(env: Env, member: Address) -> i128 {
        env.storage().persistent().get(&Key::Contribution(member)).unwrap_or(0)
    }
    pub fn contribute(env: Env, member: Address, amount: i128) {
        member.require_auth();
        let mut order = Self::order(env.clone());
        assert!(!order.paid && env.ledger().timestamp() < order.deadline, "collection closed");
        assert!(amount > 0 && amount <= order.target - order.raised, "invalid amount");
        let balance = Self::contribution(env.clone(), member.clone());
        let token = token::Client::new(&env, &order.asset);
        let escrow = env.current_contract_address();
        token.transfer(&member, &escrow, &amount);
        env.storage().persistent().set(&Key::Contribution(member), &(balance + amount));
        order.raised += amount;
        if order.raised == order.target {
            order.paid = true;
            token.transfer(&escrow, &order.supplier, &order.target);
        }
        env.storage().instance().set(&Key::Order, &order);
    }
    pub fn refund(env: Env, member: Address) {
        member.require_auth();
        let mut order = Self::order(env.clone());
        assert!(!order.paid && env.ledger().timestamp() >= order.deadline, "refund unavailable");
        let amount = Self::contribution(env.clone(), member.clone());
        assert!(amount > 0, "nothing to refund");
        env.storage().persistent().remove(&Key::Contribution(member.clone()));
        order.raised -= amount;
        env.storage().instance().set(&Key::Order, &order);
        token::Client::new(&env, &order.asset).transfer(&env.current_contract_address(), &member, &amount);
    }
}

#[cfg(test)]
mod test;
