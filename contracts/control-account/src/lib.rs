//! Account contract for the attestor and the resolver of fan-orders.
//!
//! It holds two ML-DSA-65 (FIPS 204) public keys. The active key may only
//! authorise the function names set at deployment. The recovery key may only
//! replace keys. The function being authorised decides which key is needed, so
//! neither key can do the other's work. There is no upgrade function.
#![no_std]

#[cfg(test)]
mod test;

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    Bytes, BytesN, Env, Symbol, Vec,
};

pub const PUBLIC_KEY_LEN: usize = 1952;
pub const SIGNATURE_LEN: usize = 3309;
/// FIPS 204 context string. Signers must use exactly these bytes.
pub const CONTEXT: &[u8] = b"fan-orders-control/v1";

const DAY_LEDGERS: u32 = 17_280;
const MAX_FUNCTIONS: u32 = 10;

pub type PublicKey = BytesN<PUBLIC_KEY_LEN>;

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    ActiveKey,
    RecoveryKey,
    Functions,
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadFunctions = 1,
    /// The new key is already in use as the active or the recovery key.
    KeyInUse = 2,
    /// The account may not authorise this call.
    NotAllowed = 3,
}

/// Holds the SHA-256 hash of the new key, because the key itself is 1952 bytes.
#[contractevent]
pub struct ActiveKeyReplaced {
    pub key_hash: BytesN<32>,
}

#[contractevent]
pub struct RecoveryKeyReplaced {
    pub key_hash: BytesN<32>,
}

#[contract]
pub struct ControlAccount;

#[contractimpl]
impl ControlAccount {
    /// `functions` are the only calls the active key can ever authorise.
    pub fn __constructor(
        env: Env,
        active_key: BytesN<1952>,
        recovery_key: BytesN<1952>,
        functions: Vec<Symbol>,
    ) -> Result<(), Error> {
        if functions.is_empty() || functions.len() > MAX_FUNCTIONS {
            return Err(Error::BadFunctions);
        }
        if active_key == recovery_key {
            return Err(Error::KeyInUse);
        }
        let storage = env.storage().instance();
        storage.set(&DataKey::ActiveKey, &active_key);
        storage.set(&DataKey::RecoveryKey, &recovery_key);
        storage.set(&DataKey::Functions, &functions);
        Ok(())
    }

    /// Needs a signature by the recovery key, see `__check_auth`.
    pub fn replace_active_key(env: Env, new_key: BytesN<1952>) -> Result<(), Error> {
        let key_hash = Self::replace(&env, DataKey::ActiveKey, &new_key)?;
        ActiveKeyReplaced { key_hash }.publish(&env);
        Ok(())
    }

    /// Needs a signature by the current recovery key, see `__check_auth`.
    pub fn replace_recovery_key(env: Env, new_key: BytesN<1952>) -> Result<(), Error> {
        let key_hash = Self::replace(&env, DataKey::RecoveryKey, &new_key)?;
        RecoveryKeyReplaced { key_hash }.publish(&env);
        Ok(())
    }

    pub fn active_key(env: Env) -> BytesN<1952> {
        Self::key(&env, &DataKey::ActiveKey)
    }

    pub fn recovery_key(env: Env) -> BytesN<1952> {
        Self::key(&env, &DataKey::RecoveryKey)
    }

    pub fn allowed_functions(env: Env) -> Vec<Symbol> {
        env.storage().instance().get(&DataKey::Functions).unwrap()
    }
}

impl ControlAccount {
    fn key(env: &Env, slot: &DataKey) -> PublicKey {
        env.storage().instance().get(slot).unwrap()
    }

    fn replace(env: &Env, slot: DataKey, new_key: &PublicKey) -> Result<BytesN<32>, Error> {
        env.current_contract_address().require_auth();
        if *new_key == Self::key(env, &DataKey::ActiveKey) || *new_key == Self::key(env, &DataKey::RecoveryKey) {
            return Err(Error::KeyInUse);
        }
        env.storage().instance().set(&slot, new_key);
        Ok(env.crypto().sha256(&Bytes::from(new_key.clone())).into())
    }

    /// Which key has to sign. Every call in the request must need the same one.
    fn required_key(env: &Env, contexts: &Vec<Context>) -> Result<DataKey, Error> {
        let this = env.current_contract_address();
        let functions = Self::allowed_functions(env.clone());
        let (mut active, mut recovery) = (false, false);
        for context in contexts.iter() {
            let Context::Contract(call) = context else {
                return Err(Error::NotAllowed);
            };
            if call.contract == this {
                if call.fn_name != Symbol::new(env, "replace_active_key")
                    && call.fn_name != Symbol::new(env, "replace_recovery_key")
                {
                    return Err(Error::NotAllowed);
                }
                recovery = true;
            } else if functions.contains(&call.fn_name) {
                active = true;
            } else {
                return Err(Error::NotAllowed);
            }
        }
        match (active, recovery) {
            (true, false) => Ok(DataKey::ActiveKey),
            (false, true) => Ok(DataKey::RecoveryKey),
            _ => Err(Error::NotAllowed),
        }
    }
}

#[contractimpl]
impl CustomAccountInterface for ControlAccount {
    type Signature = BytesN<3309>;
    type Error = Error;

    #[allow(non_snake_case)]
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: BytesN<3309>,
        auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let key = Self::key(&env, &Self::required_key(&env, &auth_contexts)?);
        // Traps when the signature is wrong, which refuses the authorisation.
        env.crypto().ml_dsa_65_verify(
            &key,
            &signature_payload.into(),
            &signature,
            &Bytes::from_slice(&env, CONTEXT),
        );
        env.storage().instance().extend_ttl(60 * DAY_LEDGERS, 120 * DAY_LEDGERS);
        Ok(())
    }
}
