#![no_std]
use soroban_sdk::{
    bytes, contract, contracterror, contractimpl, contracttype, symbol_short, token, Address,
    BytesN, Env, String,
};

const MAX_DURATION_SECONDS: u64 = 90 * 86_400;
// Roughly 48 hours at five seconds per ledger. Ledger cadence varies;
// deadlines do not promise archive-free access. Bounded rent keeps deployment practical.
const TTL_TARGET_LEDGERS: u32 = 34_560;

// SHA-256 of Stellar's official Testnet passphrase: Test SDF Network ; September 2015.
// Fixed to Testnet even for native XLM; this Wasm intentionally cannot initialize on Mainnet.
const TESTNET_NETWORK_ID: [u8; 32] = [
    0xce, 0xe0, 0x30, 0x2d, 0x59, 0x84, 0x4d, 0x32, 0xbd, 0xca, 0x91, 0x5c, 0x82, 0x03, 0xdd, 0x44,
    0xb3, 0x3f, 0xbb, 0x7e, 0xdc, 0x19, 0x05, 0x1e, 0xa3, 0x7a, 0xbe, 0xdf, 0x28, 0xec, 0xd4, 0x72,
];
const USDC_TESTNET_SAC: &str = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const USDC_TESTNET_ISSUER: &str = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

#[contracttype]
#[derive(Clone, Debug)]
pub struct Order {
    pub organizer: Address,
    pub supplier: Address,
    pub token: Address,
    pub target: i128,
    pub funding_deadline: u64,
    pub fulfillment_deadline: u64,
    pub terms_hash: BytesN<32>,
    pub funded: i128,
    pub approval_weight: i128,
    pub fulfillment_hash: Option<BytesN<32>>,
    pub accepted: bool,
    pub settled: bool,
    pub refunded: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Status {
    AwaitingAcceptance,
    Collecting,
    Funded,
    Fulfilled,
    Settled,
    Refundable,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct Participant {
    pub deposited: i128,
    pub approved: bool,
    pub refunded: bool,
}

#[contracttype]
enum Key {
    Order,
    Participant(Address),
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    InvalidTerms = 1,
    WrongSupplier = 2,
    WrongTerms = 3,
    WrongState = 4,
    InvalidAmount = 5,
    NotContributor = 6,
    AlreadyApproved = 7,
    InvalidEvidence = 8,
    SupplierAssetUnavailable = 9,
}

#[contract]
pub struct SakoProtectedAssets;

#[contractimpl]
impl SakoProtectedAssets {
    #[allow(clippy::too_many_arguments)]
    pub fn __constructor(
        env: Env,
        organizer: Address,
        supplier: Address,
        token: Address,
        target: i128,
        funding_deadline: u64,
        fulfillment_deadline: u64,
        terms_hash: BytesN<32>,
    ) -> Result<(), Error> {
        organizer.require_auth();
        let now = env.ledger().timestamp();
        if target <= 0
            || target > i64::MAX as i128
            || funding_deadline <= now
            || fulfillment_deadline <= funding_deadline
            || fulfillment_deadline - now > MAX_DURATION_SECONDS
            || organizer == supplier
            || supplier == env.current_contract_address()
            || !supported_asset(&env, &token)
            || (token == usdc_token(&env)
                && (organizer == usdc_issuer(&env) || supplier == usdc_issuer(&env)))
            || terms_hash.to_array() == [0; 32]
        {
            return Err(Error::InvalidTerms);
        }
        save_order(
            &env,
            &Order {
                organizer,
                supplier,
                token,
                target,
                funding_deadline,
                fulfillment_deadline,
                terms_hash,
                funded: 0,
                approval_weight: 0,
                fulfillment_hash: None,
                accepted: false,
                settled: false,
                refunded: 0,
            },
        );
        Ok(())
    }

    pub fn order(env: Env) -> Order {
        env.storage().instance().get(&Key::Order).unwrap()
    }

    pub fn status(env: Env) -> Status {
        status_at(&Self::order(env.clone()), env.ledger().timestamp())
    }

    pub fn participant(env: Env, contributor: Address) -> Option<Participant> {
        env.storage()
            .persistent()
            .get(&Key::Participant(contributor))
    }

    pub fn contribution(env: Env, contributor: Address) -> i128 {
        Self::participant(env, contributor)
            .filter(|p| !p.refunded)
            .map_or(0, |p| p.deposited)
    }

    pub fn approved(env: Env, contributor: Address) -> bool {
        Self::participant(env, contributor).is_some_and(|p| p.approved)
    }

    /// The authorization binds the exact manifest hash and this contract invocation.
    /// All other payment terms are immutable in this particular contract instance.
    pub fn accept(env: Env, supplier: Address, terms_hash: BytesN<32>) -> Result<(), Error> {
        let mut order = Self::order(env.clone());
        if supplier != order.supplier {
            return Err(Error::WrongSupplier);
        }
        supplier.require_auth();
        if terms_hash != order.terms_hash {
            return Err(Error::WrongTerms);
        }
        if status_at(&order, env.ledger().timestamp()) != Status::AwaitingAcceptance {
            return Err(Error::WrongState);
        }
        // For a credit asset the supplier must already be able to receive it.
        // This checks current trustline authorization, not future availability or limit headroom.
        if order.token == usdc_token(&env)
            && !matches!(
                token::StellarAssetClient::new(&env, &order.token).try_authorized(&supplier),
                Ok(Ok(true))
            )
        {
            return Err(Error::SupplierAssetUnavailable);
        }
        order.accepted = true;
        save_order(&env, &order);
        env.events()
            .publish((symbol_short!("accept"), supplier), terms_hash);
        Ok(())
    }

    pub fn contribute(env: Env, contributor: Address, amount: i128) -> Result<(), Error> {
        let mut order = Self::order(env.clone());
        if status_at(&order, env.ledger().timestamp()) != Status::Collecting {
            return Err(Error::WrongState);
        }
        if amount <= 0 || amount > order.target - order.funded {
            return Err(Error::InvalidAmount);
        }
        if contributor == order.supplier
            || contributor == env.current_contract_address()
            || (order.token == usdc_token(&env) && contributor == usdc_issuer(&env))
        {
            return Err(Error::NotContributor);
        }
        contributor.require_auth();
        let mut member =
            Self::participant(env.clone(), contributor.clone()).unwrap_or(Participant {
                deposited: 0,
                approved: false,
                refunded: false,
            });
        // Both sums are bounded by target. Only one of the two pinned Stellar asset contracts can be called.
        // Host atomicity rolls back writes and transfers together if any step fails.
        member.deposited += amount;
        order.funded += amount;
        token_client(&env, &order.token).transfer(
            &contributor,
            &env.current_contract_address(),
            &amount,
        );
        save_participant(&env, contributor.clone(), &member);
        save_order(&env, &order);
        env.events()
            .publish((symbol_short!("fund"), contributor), (amount, order.funded));
        Ok(())
    }

    /// A supplier declaration references evidence; it is not independent evidence of physical delivery.
    pub fn declare_fulfillment(
        env: Env,
        supplier: Address,
        evidence_hash: BytesN<32>,
    ) -> Result<(), Error> {
        let mut order = Self::order(env.clone());
        if supplier != order.supplier {
            return Err(Error::WrongSupplier);
        }
        supplier.require_auth();
        if status_at(&order, env.ledger().timestamp()) != Status::Funded {
            return Err(Error::WrongState);
        }
        if evidence_hash.to_array() == [0; 32] {
            return Err(Error::InvalidEvidence);
        }
        order.fulfillment_hash = Some(evidence_hash.clone());
        save_order(&env, &order);
        env.events()
            .publish((symbol_short!("fulfill"), supplier), evidence_hash);
        Ok(())
    }

    /// Each contributor's approval counts once, weighted by actual deposited units.
    /// Strict majority, not an exactly half vote, releases to the pinned supplier.
    pub fn approve(env: Env, contributor: Address) -> Result<(), Error> {
        let mut order = Self::order(env.clone());
        if status_at(&order, env.ledger().timestamp()) != Status::Fulfilled {
            return Err(Error::WrongState);
        }
        let mut member =
            Self::participant(env.clone(), contributor.clone()).ok_or(Error::NotContributor)?;
        contributor.require_auth();
        if member.approved {
            return Err(Error::AlreadyApproved);
        }
        member.approved = true;
        order.approval_weight += member.deposited;
        let settles = order.approval_weight > order.target / 2;
        if settles {
            order.settled = true;
        }
        save_participant(&env, contributor.clone(), &member);
        save_order(&env, &order);
        env.events().publish(
            (symbol_short!("approve"), contributor),
            (member.deposited, order.approval_weight),
        );
        if settles {
            token_client(&env, &order.token).transfer(
                &env.current_contract_address(),
                &order.supplier,
                &order.target,
            );
            env.events()
                .publish((symbol_short!("settle"), order.supplier), order.target);
        }
        Ok(())
    }

    pub fn refund(env: Env, contributor: Address) -> Result<i128, Error> {
        let mut order = Self::order(env.clone());
        if status_at(&order, env.ledger().timestamp()) != Status::Refundable {
            return Err(Error::WrongState);
        }
        let mut member = Self::participant(env.clone(), contributor.clone())
            .filter(|p| !p.refunded)
            .ok_or(Error::NotContributor)?;
        contributor.require_auth();
        let amount = member.deposited;
        member.refunded = true;
        order.refunded += amount;
        save_participant(&env, contributor.clone(), &member);
        save_order(&env, &order);
        token_client(&env, &order.token).transfer(
            &env.current_contract_address(),
            &contributor,
            &amount,
        );
        env.events().publish(
            (symbol_short!("refund"), contributor),
            (amount, order.refunded),
        );
        Ok(amount)
    }

    /// Permissionless TTL maintenance for this contract and optionally one known member.
    /// An archived entry must first be restored by network transaction machinery.
    pub fn maintain(env: Env, contributor: Option<Address>) {
        extend_order(&env);
        if let Some(member) = contributor {
            let key = Key::Participant(member);
            if env.storage().persistent().has(&key) {
                extend_participant(&env, &key);
            }
        }
    }
}

fn status_at(order: &Order, now: u64) -> Status {
    if order.settled {
        Status::Settled
    } else if (!order.accepted || order.funded < order.target) && now >= order.funding_deadline
        || order.funded == order.target && now >= order.fulfillment_deadline
    {
        Status::Refundable
    } else if !order.accepted {
        Status::AwaitingAcceptance
    } else if order.funded < order.target {
        Status::Collecting
    } else if order.fulfillment_hash.is_none() {
        Status::Funded
    } else {
        Status::Fulfilled
    }
}

fn native_token(env: &Env) -> Address {
    // Asset XDR for ASSET_TYPE_NATIVE is its zero discriminant with no further fields.
    env.deployer()
        .with_stellar_asset(bytes!(env, [0, 0, 0, 0]))
        .deployed_address()
}

fn usdc_token(env: &Env) -> Address {
    Address::from_string(&String::from_str(env, USDC_TESTNET_SAC))
}

fn usdc_issuer(env: &Env) -> Address {
    Address::from_string(&String::from_str(env, USDC_TESTNET_ISSUER))
}

fn supported_asset(env: &Env, token: &Address) -> bool {
    env.ledger().network_id() == BytesN::from_array(env, &TESTNET_NETWORK_ID)
        && (*token == native_token(env) || *token == usdc_token(env))
}

fn token_client<'a>(env: &Env, token: &Address) -> token::Client<'a> {
    token::Client::new(env, token)
}

fn extend_order(env: &Env) {
    let ttl = env.storage().max_ttl().min(TTL_TARGET_LEDGERS);
    env.storage().instance().extend_ttl(ttl / 2, ttl);
}

fn extend_participant(env: &Env, key: &Key) {
    let ttl = env.storage().max_ttl().min(TTL_TARGET_LEDGERS);
    env.storage().persistent().extend_ttl(key, ttl / 2, ttl);
}

fn save_order(env: &Env, order: &Order) {
    env.storage().instance().set(&Key::Order, order);
    extend_order(env);
}

fn save_participant(env: &Env, contributor: Address, member: &Participant) {
    let key = Key::Participant(contributor);
    env.storage().persistent().set(&key, member);
    extend_participant(env, &key);
}

#[cfg(test)]
mod test;
