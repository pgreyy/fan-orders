//! Every call here carries a real signed authorisation entry, and the attestor
//! calls go through the real fan-orders contract. Nothing is mocked when a
//! signature is checked.
extern crate std;

use super::*;
use fan_orders::{FanOrders, FanOrdersClient, Windows};
use ml_dsa::{ExpandedSigningKey, MlDsa65};
use soroban_sdk::{
    testutils::Address as _,
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{
        HashIdPreimage, HashIdPreimageSorobanAuthorization, InvokeContractArgs, Limits, ScVal,
        SorobanAddressCredentials, SorobanAuthorizationEntry, SorobanAuthorizedFunction,
        SorobanAuthorizedInvocation, SorobanCredentials, WriteXdr,
    },
    Address, IntoVal, TryFromVal, Val,
};

type Key = ExpandedSigningKey<MlDsa65>;

struct Setup {
    env: Env,
    account: ControlAccountClient<'static>,
    orders: FanOrdersClient<'static>,
    token: TokenClient<'static>,
    organiser: Address,
    active: Key,
    recovery: Key,
    nonce: core::cell::Cell<i64>,
}

fn key(seed: u8) -> Key {
    ExpandedSigningKey::from_seed(&[seed; 32].into())
}

fn public(env: &Env, key: &Key) -> PublicKey {
    BytesN::from_array(env, &key.verifying_key().encode().into())
}

fn setup() -> Setup {
    let env = Env::default();
    let (active, recovery) = (key(1), key(2));
    let names = ["set_id_flag", "confirm_box", "mark_delivered", "reject_tracking"];
    let mut functions = Vec::new(&env);
    for name in names {
        functions.push_back(Symbol::new(&env, name));
    }
    let account = env.register(ControlAccount, (public(&env, &active), public(&env, &recovery), functions));
    let token = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let orders = env.register(
        FanOrders,
        (
            account.clone(),
            Address::generate(&env),
            Address::generate(&env),
            vec![&env, token.clone()],
            Windows::standard(),
            1u64,
        ),
    );
    env.mock_all_auths();
    StellarAssetClient::new(&env, &token).mint(&account, &100);
    env.set_auths(&[]);
    Setup {
        account: ControlAccountClient::new(&env, &account),
        orders: FanOrdersClient::new(&env, &orders),
        token: TokenClient::new(&env, &token),
        organiser: Address::generate(&env),
        env,
        active,
        recovery,
        nonce: core::cell::Cell::new(0),
    }
}

impl Setup {
    /// Signs one call for the control-account and attaches it to the next call.
    fn authorise(&self, signer: &Key, contract: &Address, function: &str, args: Vec<Val>) {
        self.nonce.set(self.nonce.get() + 1);
        let env = &self.env;
        let args: std::vec::Vec<ScVal> = args.iter().map(|v| ScVal::try_from_val(env, &v).unwrap()).collect();
        let invocation = SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: contract.into(),
                function_name: function.try_into().unwrap(),
                args: args.try_into().unwrap(),
            }),
            sub_invocations: Default::default(),
        };
        let (nonce, signature_expiration_ledger) = (self.nonce.get(), env.ledger().sequence() + 100);
        let preimage = HashIdPreimage::SorobanAuthorization(HashIdPreimageSorobanAuthorization {
            network_id: env.ledger().network_id().to_array().into(),
            nonce,
            signature_expiration_ledger,
            invocation: invocation.clone(),
        });
        let bytes = Bytes::from_slice(env, &preimage.to_xdr(Limits::none()).unwrap());
        let payload = env.crypto().sha256(&bytes).to_array();
        let signature = signer.sign_deterministic(&payload, CONTEXT).unwrap().encode();
        let signature: BytesN<SIGNATURE_LEN> = BytesN::from_array(env, &signature.into());
        env.set_auths(&[SorobanAuthorizationEntry {
            credentials: SorobanCredentials::Address(SorobanAddressCredentials {
                address: (&self.account.address).into(),
                nonce,
                signature_expiration_ledger,
                signature: ScVal::try_from_val(env, &signature.to_val()).unwrap(),
            }),
            root_invocation: invocation,
        }]);
    }

    /// Sets the organiser's ID flag through fan-orders. True when accepted.
    fn set_flag(&self, signer: &Key, valid_until: u64) -> bool {
        let args = (self.organiser.clone(), valid_until).into_val(&self.env);
        self.authorise(signer, &self.orders.address, "set_id_flag", args);
        let accepted = self.orders.try_set_id_flag(&self.organiser, &valid_until).is_ok();
        assert_eq!(self.orders.id_flag(&self.organiser) == valid_until, accepted);
        accepted
    }

    fn replace_active(&self, signer: &Key, new_key: &Key) -> bool {
        let new_key = public(&self.env, new_key);
        let args = (new_key.clone(),).into_val(&self.env);
        self.authorise(signer, &self.account.address, "replace_active_key", args);
        self.account.try_replace_active_key(&new_key).is_ok()
    }
}

#[test]
fn active_key_works_for_an_allowed_function() {
    let s = setup();
    assert!(s.set_flag(&s.active, 1_000));
}

#[test]
fn wrong_key_and_disallowed_function_are_refused() {
    let s = setup();
    assert!(!s.set_flag(&key(9), 1_000));
    assert!(!s.set_flag(&s.recovery, 1_000));

    // A correctly signed token transfer.
    let to = Address::generate(&s.env);
    let args = (s.account.address.clone(), to.clone(), 1i128).into_val(&s.env);
    s.authorise(&s.active, &s.token.address, "transfer", args);
    assert!(s.token.try_transfer(&s.account.address, &to, &1).is_err());
    assert_eq!(s.token.balance(&s.account.address), 100);

    // The active key cannot change keys.
    assert!(!s.replace_active(&s.active, &key(3)));
    let new_key = public(&s.env, &key(3));
    s.authorise(&s.active, &s.account.address, "replace_recovery_key", (new_key.clone(),).into_val(&s.env));
    assert!(s.account.try_replace_recovery_key(&new_key).is_err());
    assert_eq!(s.account.active_key(), public(&s.env, &s.active));
    assert_eq!(s.account.recovery_key(), public(&s.env, &s.recovery));
}

#[test]
fn after_replacement_only_the_new_key_works() {
    let s = setup();
    let new_key = key(3);
    assert!(s.set_flag(&s.active, 1_000));
    assert!(s.replace_active(&s.recovery, &new_key));
    assert!(!s.set_flag(&s.active, 2_000));
    assert!(s.set_flag(&new_key, 2_000));
}
