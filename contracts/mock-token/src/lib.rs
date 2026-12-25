//! A worthless test currency for the testnet site, built on the OpenZeppelin
//! fungible token. The name and symbol are set when it is deployed.
#![no_std]

use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, MuxedAddress, String, Symbol, Vec};
use stellar_tokens::fungible::{Base, FungibleToken};

const MINTER: Symbol = symbol_short!("MINTER");

#[contract]
pub struct MockToken;

#[contractimpl]
impl MockToken {
    pub fn __constructor(e: &Env, minter: Address, name: String, symbol: String) {
        Base::set_metadata(e, 7, name, symbol);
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
impl FungibleToken for MockToken {
    type ContractType = Base;
}
