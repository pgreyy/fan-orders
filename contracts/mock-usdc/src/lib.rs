//! MOCK USDC. A worthless test token for the testnet demo, built on the
//! OpenZeppelin fungible token. It is not issued by Circle and has no value.
#![no_std]

use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, MuxedAddress, String, Symbol, Vec};
use stellar_tokens::fungible::{Base, FungibleToken};

const MINTER: Symbol = symbol_short!("MINTER");

#[contract]
pub struct MockUsdc;

#[contractimpl]
impl MockUsdc {
    pub fn __constructor(e: &Env, minter: Address) {
        Base::set_metadata(
            e,
            7,
            String::from_str(e, "MOCK USDC (testnet demo, no value)"),
            String::from_str(e, "mockUSDC"),
        );
        e.storage().instance().set(&MINTER, &minter);
    }

    /// Mints the same amount to every address in `to`.
    pub fn mint_many(e: &Env, to: Vec<Address>, amount: i128) {
        let minter: Address = e.storage().instance().get(&MINTER).expect("minter is set");
        minter.require_auth();
        for account in to.iter() {
            Base::mint(e, &account, amount);
        }
    }
}

#[contractimpl(contracttrait)]
impl FungibleToken for MockUsdc {
    type ContractType = Base;
}
