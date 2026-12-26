use super::*;
use fan_orders::{FanOrders, FanOrdersClient, Item, Terms, Windows};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::StellarAssetClient,
    vec,
};

const ONE: i128 = 10_000_000;
const T0: u64 = 1_800_000_000;
const NAIRA_RATE: i128 = 13_965_000_000; // 1396.5
const FLOAT: i128 = 1_000_000 * ONE;
const FAN_NAIRA: i128 = 698_250 * ONE;
/// $16 + $4 shipping + $2 fee + 2% of $20.
const PAID: i128 = 224_000_000;

struct Setup {
    env: Env,
    exchange: ExchangeClient<'static>,
    orders: FanOrdersClient<'static>,
    usd: TokenClient<'static>,
    naira: TokenClient<'static>,
    other: Address,
    fan: Address,
}

fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let token = || env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let (usd, naira, other) = (token(), token(), token());
    let (organiser, fan) = (Address::generate(&env), Address::generate(&env));
    let orders = env.register(
        FanOrders,
        (
            Address::generate(&env),
            Address::generate(&env),
            Address::generate(&env),
            vec![&env, usd.clone()],
            Windows::standard(),
            1u64,
        ),
    );
    let exchange = env.register(
        Exchange,
        (Address::generate(&env), orders.clone(), usd.clone(), vec![&env, (naira.clone(), NAIRA_RATE)]),
    );
    for token in [&usd, &naira] {
        StellarAssetClient::new(&env, token).mint(&exchange, &FLOAT);
    }
    StellarAssetClient::new(&env, &naira).mint(&fan, &FAN_NAIRA);
    StellarAssetClient::new(&env, &other).mint(&fan, &FAN_NAIRA);
    let orders = FanOrdersClient::new(&env, &orders);
    orders.set_id_flag(&organiser, &(T0 + 1_000_000));
    orders.open_order(
        &organiser,
        &Terms {
            token: usd.clone(),
            items: vec![&env, Item { price: 16 * ONE, group_shipping: 4 * ONE, max_quantity: 10 }],
            min_units: 1,
            join_deadline: T0 + 86_400,
            lock_deposit: 3 * 86_400,
            ship_by: T0 + 30 * 86_400,
            fee_per_unit: 2 * ONE,
            max_postage: 5 * ONE,
        },
    );
    Setup {
        exchange: ExchangeClient::new(&env, &exchange),
        usd: TokenClient::new(&env, &usd),
        naira: TokenClient::new(&env, &naira),
        env,
        orders,
        other,
        fan,
    }
}

impl Setup {
    /// (fan naira, fan dollars, exchange naira, exchange dollars, order dollars)
    fn balances(&self) -> (i128, i128, i128, i128, i128) {
        let exchange = &self.exchange.address;
        (
            self.naira.balance(&self.fan),
            self.usd.balance(&self.fan),
            self.naira.balance(exchange),
            self.usd.balance(exchange),
            self.usd.balance(&self.orders.address),
        )
    }
}

#[test]
fn naira_join_moves_exact_amounts() {
    let s = setup();
    let cost = 312_816_000_000; // 22.40 x 1396.5 = 31,281.60 naira
    assert_eq!(s.exchange.quote_in(&s.naira.address, &PAID), cost);
    s.exchange.join_with(&s.fan, &s.naira.address, &cost, &1, &vec![&s.env, 1]);
    assert_eq!(s.balances(), (FAN_NAIRA - cost, 0, FLOAT + cost, FLOAT - PAID, PAID));
    assert_eq!(s.orders.get_fan(&1, &s.fan).units, 1);
}

#[test]
fn max_in_too_low_changes_nothing() {
    let s = setup();
    let before = s.balances();
    let result = s.exchange.try_join_with(&s.fan, &s.naira.address, &312_815_999_999, &1, &vec![&s.env, 1]);
    assert_eq!(result, Err(Ok(Error::RateMoved)));
    assert_eq!(s.balances(), before);
    assert_eq!(s.orders.get_order(&1).units, 0);
}

#[test]
fn unlisted_token_is_refused() {
    let s = setup();
    let result = s.exchange.try_join_with(&s.fan, &s.other, &FAN_NAIRA, &1, &vec![&s.env, 1]);
    assert_eq!(result, Err(Ok(Error::TokenNotListed)));
    assert_eq!(TokenClient::new(&s.env, &s.other).balance(&s.fan), FAN_NAIRA);
}

#[test]
fn leave_and_change_in_one_call() {
    let s = setup();
    let cost = 312_816_000_000;
    StellarAssetClient::new(&s.env, &s.usd.address).mint(&s.fan, &(7 * ONE));
    s.exchange.join_with(&s.fan, &s.naira.address, &cost, &1, &vec![&s.env, 1]);
    let inside = s.balances();
    // A rate that moved: still in the order, nothing changed hands.
    let result = s.exchange.try_leave_with(&s.fan, &s.naira.address, &(cost + 1), &1);
    assert_eq!(result, Err(Ok(Error::RateMoved)));
    assert_eq!(s.balances(), inside);
    assert_eq!(s.orders.get_order(&1).units, 1);

    // Only the refund is changed. Dollars the fan already had stay dollars.
    assert_eq!(s.exchange.leave_with(&s.fan, &s.naira.address, &cost, &1), cost);
    assert_eq!(s.balances(), (FAN_NAIRA, 7 * ONE, FLOAT, FLOAT, 0));
    assert_eq!(s.orders.get_order(&1).units, 0);
    assert!(s.exchange.try_leave_with(&s.fan, &s.naira.address, &1, &1).is_err());
}

#[test]
fn leave_and_change_needs_the_fan() {
    let s = setup();
    s.exchange.join_with(&s.fan, &s.naira.address, &312_816_000_000, &1, &vec![&s.env, 1]);
    let inside = s.balances();
    s.env.set_auths(&[]);
    assert!(s.exchange.try_leave_with(&s.fan, &s.naira.address, &1, &1).is_err());
    assert_eq!(s.balances(), inside);
}
