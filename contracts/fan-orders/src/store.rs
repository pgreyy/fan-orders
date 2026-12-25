//! Storage access and the only two functions that move money.
use crate::events::CreditStored;
use crate::types::*;
use soroban_sdk::{token::TokenClient, Address, Env, IntoVal, TryFromVal, Val, Vec};

const DAY_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 60 * DAY_LEDGERS;
const TTL_TARGET: u32 = 120 * DAY_LEDGERS;

pub fn read<T: TryFromVal<Env, Val>>(env: &Env, key: &DataKey) -> Option<T> {
    env.storage().persistent().get(key)
}

pub fn write<T: IntoVal<Env, Val>>(env: &Env, key: &DataKey, value: &T) {
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, TTL_THRESHOLD, TTL_TARGET);
}

pub fn keep_alive(env: &Env) {
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_TARGET);
}

pub fn config(env: &Env) -> Config {
    env.storage().instance().get(&DataKey::Config).unwrap()
}

pub fn order(env: &Env, id: u64) -> Result<Order, Error> {
    read(env, &DataKey::Order(id)).ok_or(Error::OrderNotFound)
}

pub fn save_order(env: &Env, id: u64, order: &Order) {
    keep_alive(env);
    write(env, &DataKey::Order(id), order);
}

pub fn fan(env: &Env, id: u64, address: &Address) -> Result<Fan, Error> {
    read(env, &DataKey::Fan(id, address.clone())).ok_or(Error::FanNotFound)
}

pub fn save_fan(env: &Env, id: u64, address: &Address, fan: &Fan) {
    write(env, &DataKey::Fan(id, address.clone()), fan);
}

pub fn fans(env: &Env, id: u64) -> Vec<Address> {
    read(env, &DataKey::Fans(id)).unwrap_or(Vec::new(env))
}

pub fn backers(env: &Env, id: u64) -> Vec<Backer> {
    read(env, &DataKey::Backers(id)).unwrap_or(Vec::new(env))
}

pub fn record(env: &Env, organiser: &Address) -> Record {
    read(env, &DataKey::Record(organiser.clone())).unwrap_or(Record {
        completed_orders: 0,
        largest_completed: 0,
        defaulted: false,
    })
}

pub fn open_purchase(env: &Env, organiser: &Address) -> i128 {
    read(env, &DataKey::OpenPurchase(organiser.clone())).unwrap_or(0)
}

pub fn change_open_purchase(env: &Env, organiser: &Address, change: i128) {
    let total = open_purchase(env, organiser) + change;
    write(env, &DataKey::OpenPurchase(organiser.clone()), &total);
}

/// Moves money from `from` into the contract and books it on the order.
pub fn take(env: &Env, order: &mut Order, from: &Address, amount: i128) {
    if amount > 0 {
        TokenClient::new(env, &order.terms.token).transfer(from, &env.current_contract_address(), &amount);
        order.money_in += amount;
    }
}

/// Pays `to` from the money held for this order, and never from another order.
///
/// If the token refuses the transfer (for example the account cannot hold the
/// token any more) the amount is kept as a credit the owner can claim later,
/// so one broken account cannot block everybody else in a batch.
pub fn pay(env: &Env, order: &mut Order, to: &Address, amount: i128) -> Result<(), Error> {
    if amount <= 0 {
        return Ok(());
    }
    if order.money_in - order.money_out < amount {
        return Err(Error::NotEnoughHeld);
    }
    order.money_out += amount;
    let token = order.terms.token.clone();
    let sent = TokenClient::new(env, &token).try_transfer(&env.current_contract_address(), to, &amount);
    if !matches!(sent, Ok(Ok(()))) {
        let key = DataKey::Credit(token.clone(), to.clone());
        let owed: i128 = read(env, &key).unwrap_or(0);
        write(env, &key, &(owed + amount));
        CreditStored { token, to: to.clone(), amount }.publish(env);
    }
    Ok(())
}
