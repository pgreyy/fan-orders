//! Lets a person pay a fan order in their own test currency in one transaction.
//!
//! It holds a float of every mock token and swaps at rates the admin sets, with
//! no spread and no fee. It never holds anyone's order: joins, postage and
//! deposits are recorded for the person, and refunds go straight to them.
//! There is no upgrade function.
#![no_std]

#[cfg(test)]
mod test;

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype, token::TokenClient,
    Address, Env, Map, Symbol, TryFromVal, Val, Vec,
};

/// Rates are units of a currency per dollar, times 10^7.
const SCALE: i128 = 10_000_000;
const DAY_LEDGERS: u32 = 17_280;

/// The parts of the fan-orders contract used here. Structs are read as maps, so
/// only the one field that matters has to be known.
#[contractclient(name = "OrdersClient")]
pub trait Orders {
    fn quote(env: Env, order_id: u64, quantities: Vec<u32>) -> Map<Symbol, Val>;
    fn get_fan(env: Env, order_id: u64, fan: Address) -> Map<Symbol, Val>;
    fn join(env: Env, order_id: u64, fan: Address, quantities: Vec<u32>);
    fn leave(env: Env, order_id: u64, fan: Address);
    fn pay_postage(env: Env, order_id: u64, fan: Address);
    fn fund_deposit(env: Env, order_id: u64, from: Address, amount: i128) -> Val;
}

#[contracttype]
enum DataKey {
    Admin,
    Orders,
    Usd,
    Rate(Address),
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    TokenNotListed = 1,
    BadRate = 2,
    BadAmount = 3,
    /// The price is above `max_in`, or the result is below `min_out`.
    RateMoved = 4,
}

#[contractevent]
pub struct Swapped {
    #[topic]
    pub person: Address,
    #[topic]
    pub token_in: Address,
    #[topic]
    pub token_out: Address,
    pub amount_in: i128,
    pub amount_out: i128,
}

#[contractevent]
pub struct RateSet {
    #[topic]
    pub token: Address,
    pub rate: i128,
}

#[contract]
pub struct Exchange;

#[contractimpl]
impl Exchange {
    pub fn __constructor(
        env: Env,
        admin: Address,
        orders: Address,
        usd: Address,
        rates: Vec<(Address, i128)>,
    ) -> Result<(), Error> {
        let store = env.storage().instance();
        store.set(&DataKey::Admin, &admin);
        store.set(&DataKey::Orders, &orders);
        store.set(&DataKey::Usd, &usd);
        for (token, rate) in rates.iter() {
            save_rate(&env, token, rate)?;
        }
        Ok(())
    }

    /// Joins an order for `fan`, paid in `token_in`.
    pub fn join_with(
        env: Env,
        fan: Address,
        token_in: Address,
        max_in: i128,
        order_id: u64,
        quantities: Vec<u32>,
    ) -> Result<(), Error> {
        fan.require_auth();
        let orders = orders(&env);
        let usd = field(&env, &orders.quote(&order_id, &quantities), "total");
        swap_in(&env, &fan, &token_in, max_in, usd)?;
        orders.join(&order_id, &fan, &quantities);
        Ok(())
    }

    /// Pays the home postage the organiser asked `fan` for.
    pub fn postage_with(
        env: Env,
        fan: Address,
        token_in: Address,
        max_in: i128,
        order_id: u64,
    ) -> Result<(), Error> {
        fan.require_auth();
        let orders = orders(&env);
        let usd = field(&env, &orders.get_fan(&order_id, &fan), "postage");
        swap_in(&env, &fan, &token_in, max_in, usd)?;
        orders.pay_postage(&order_id, &fan);
        Ok(())
    }

    /// Puts `amount` dollars into an order's deposit for `from`.
    pub fn deposit_with(
        env: Env,
        from: Address,
        token_in: Address,
        max_in: i128,
        order_id: u64,
        amount: i128,
    ) -> Result<(), Error> {
        from.require_auth();
        swap_in(&env, &from, &token_in, max_in, amount)?;
        orders(&env).fund_deposit(&order_id, &from, &amount);
        Ok(())
    }

    /// Turns dollars back into another currency. Returns the amount paid out.
    pub fn change_back(
        env: Env,
        from: Address,
        token_out: Address,
        usd_amount: i128,
        min_out: i128,
    ) -> Result<i128, Error> {
        from.require_auth();
        swap_out(&env, &from, &token_out, usd_amount, min_out)
    }

    /// Leaves an order and turns the dollars that come back into `token_out`.
    /// Returns the amount paid out. When the change fails, nobody leaves.
    pub fn leave_with(
        env: Env,
        fan: Address,
        token_out: Address,
        min_out: i128,
        order_id: u64,
    ) -> Result<i128, Error> {
        fan.require_auth();
        let usd = TokenClient::new(&env, &usd(&env));
        let before = usd.balance(&fan);
        orders(&env).leave(&order_id, &fan);
        swap_out(&env, &fan, &token_out, usd.balance(&fan) - before, min_out)
    }

    /// What `usd_amount` dollars cost in `token_in`, rounded up.
    pub fn quote_in(env: Env, token_in: Address, usd_amount: i128) -> Result<i128, Error> {
        if usd_amount <= 0 {
            return Err(Error::BadAmount);
        }
        Ok((usd_amount * rate(&env, &token_in)? + SCALE - 1) / SCALE)
    }

    /// Admin only.
    pub fn set_rate(env: Env, token: Address, rate: i128) -> Result<(), Error> {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        save_rate(&env, token, rate)
    }
}

/// Takes the person's currency and sends them the exact dollars for it.
fn swap_in(env: &Env, person: &Address, token_in: &Address, max_in: i128, usd_amount: i128) -> Result<(), Error> {
    env.storage().instance().extend_ttl(60 * DAY_LEDGERS, 120 * DAY_LEDGERS);
    let amount_in = Exchange::quote_in(env.clone(), token_in.clone(), usd_amount)?;
    if amount_in > max_in {
        return Err(Error::RateMoved);
    }
    let (usd, here) = (usd(env), env.current_contract_address());
    TokenClient::new(env, token_in).transfer(person, &here, &amount_in);
    TokenClient::new(env, &usd).transfer(&here, person, &usd_amount);
    Swapped {
        person: person.clone(),
        token_in: token_in.clone(),
        token_out: usd,
        amount_in,
        amount_out: usd_amount,
    }
    .publish(env);
    Ok(())
}

/// Takes exact dollars from the person and sends them another currency.
fn swap_out(env: &Env, person: &Address, token_out: &Address, usd_amount: i128, min_out: i128) -> Result<i128, Error> {
    if usd_amount <= 0 {
        return Err(Error::BadAmount);
    }
    let amount_out = usd_amount * rate(env, token_out)? / SCALE;
    if amount_out <= 0 || amount_out < min_out {
        return Err(Error::RateMoved);
    }
    let (usd, here) = (usd(env), env.current_contract_address());
    TokenClient::new(env, &usd).transfer(person, &here, &usd_amount);
    TokenClient::new(env, token_out).transfer(&here, person, &amount_out);
    Swapped {
        person: person.clone(),
        token_in: usd,
        token_out: token_out.clone(),
        amount_in: usd_amount,
        amount_out,
    }
    .publish(env);
    Ok(amount_out)
}

fn field(env: &Env, map: &Map<Symbol, Val>, name: &str) -> i128 {
    i128::try_from_val(env, &map.get_unchecked(Symbol::new(env, name))).unwrap()
}

fn orders(env: &Env) -> OrdersClient<'_> {
    OrdersClient::new(env, &env.storage().instance().get(&DataKey::Orders).unwrap())
}

fn usd(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Usd).unwrap()
}

fn rate(env: &Env, token: &Address) -> Result<i128, Error> {
    env.storage().instance().get(&DataKey::Rate(token.clone())).ok_or(Error::TokenNotListed)
}

fn save_rate(env: &Env, token: Address, rate: i128) -> Result<(), Error> {
    if rate <= 0 {
        return Err(Error::BadRate);
    }
    env.storage().instance().set(&DataKey::Rate(token.clone()), &rate);
    RateSet { token, rate }.publish(env);
    Ok(())
}
