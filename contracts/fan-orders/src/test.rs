use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec,
};

const T0: u64 = 1_800_000_000;
const DAY: u64 = 86_400;
const PRICE: i128 = 18 * USDC;
const SHIPPING: i128 = 2 * USDC;
const PURCHASE: i128 = 20 * USDC;
const FEE: i128 = 2 * USDC;
const APP_FEE: i128 = PURCHASE * 2 / 100;
const FAN_START: i128 = 100 * USDC;
const BIG_START: i128 = 10_000 * USDC;

struct Setup {
    env: Env,
    contract: FanOrdersClient<'static>,
    token: TokenClient<'static>,
    organiser: Address,
    app_wallet: Address,
    fans: Vec<Address>,
    minted: i128,
}

/// Opens an order with a 7 day join deadline and a 30 day ship-by date, and
/// lets `fan_count` fans join with one unit each.
fn setup(fan_count: u32, min_units: u32, largest_completed: i128) -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    // The test host also bills its own auth recording to this budget. Mainnet
    // resource limits per call are still enforced separately by the SDK.
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(T0);
    let issuer = Address::generate(&env);
    let asset = env.register_stellar_asset_contract_v2(issuer).address();
    let mint = StellarAssetClient::new(&env, &asset);
    let (organiser, app_wallet) = (Address::generate(&env), Address::generate(&env));
    let id = env.register(
        FanOrders,
        (
            Address::generate(&env),
            Address::generate(&env),
            app_wallet.clone(),
            vec![&env, asset.clone()],
            Windows::standard(),
        ),
    );
    let contract = FanOrdersClient::new(&env, &id);
    contract.set_id_flag(&organiser, &(T0 + 365 * DAY));
    if largest_completed > 0 {
        let record = Record { completed_orders: 1, largest_completed, defaulted: false };
        env.as_contract(&id, || write(&env, &DataKey::Record(organiser.clone()), &record));
    }
    mint.mint(&organiser, &BIG_START);
    contract.open_order(
        &organiser,
        &Terms {
            token: asset.clone(),
            items: vec![&env, Item { price: PRICE, group_shipping: SHIPPING, max_quantity: 100 }],
            min_units,
            join_deadline: T0 + 7 * DAY,
            ship_by: T0 + 30 * DAY,
            fee_per_unit: FEE,
            max_postage: 5 * USDC,
        },
    );
    let mut fans = Vec::new(&env);
    for _ in 0..fan_count {
        let fan = Address::generate(&env);
        mint.mint(&fan, &FAN_START);
        contract.join(&1, &fan, &vec![&env, 1]);
        fans.push_back(fan);
    }
    let minted = BIG_START + FAN_START * fan_count as i128;
    let token = TokenClient::new(&env, &asset);
    let setup = Setup { env, contract, token, organiser, app_wallet, fans, minted };
    setup.check_money();
    setup
}

impl Setup {
    /// Money in = money out + money held, against real token balances.
    fn check_money(&self) {
        let order = self.contract.get_order(&1);
        let held = self.token.balance(&self.contract.address);
        assert_eq!(order.money_in, order.money_out + held);
        let outside: i128 = self.fans.iter().map(|f| self.token.balance(&f)).sum::<i128>()
            + self.token.balance(&self.organiser)
            + self.token.balance(&self.app_wallet);
        assert_eq!(self.minted, outside + held);
    }

    fn at_day(&self, day: u64) {
        self.env.ledger().set_timestamp(T0 + day * DAY);
    }

    fn lock_deposit(&self) {
        self.at_day(7);
        let deposit = self.contract.deposit_needed_now(&1);
        assert_eq!(self.contract.fund_deposit(&1, &self.organiser, &deposit), Status::Active);
        self.check_money();
    }

    fn track(&self, fan: &Address) {
        let hash = BytesN::from_array(&self.env, &[7; 32]);
        self.contract.submit_tracking(&1, &vec![&self.env, Tracking { fan: fan.clone(), hash }]);
    }
}

#[test]
fn missed_minimum_refunds_everyone() {
    let s = setup(25, 30, 0);
    assert_eq!(s.contract.try_refund_batch(&1, &20), Err(Ok(Error::TooEarly)));
    s.at_day(7);
    assert_eq!(s.contract.refund_batch(&1, &20), Status::Refunding);
    s.check_money();
    assert_eq!(s.contract.refund_batch(&1, &20), Status::Refunded);
    s.check_money();
    for fan in s.fans.iter() {
        assert_eq!(s.token.balance(&fan), FAN_START);
    }
    assert_eq!(s.token.balance(&s.contract.address), 0);
}

#[test]
fn default_payout_maths() {
    // (parcels completed of 40, share of purchase money each waiting fan gets)
    for (completed, share, bps) in [(0u32, 16 * USDC, 8_000), (8, 20 * USDC, 10_000)] {
        let s = setup(40, 40, 400 * USDC);
        s.lock_deposit();
        assert_eq!(s.contract.get_order(&1).deposit_left, 640 * USDC);
        for fan in s.fans.iter().take(completed as usize) {
            s.track(&fan);
            s.contract.confirm_parcel(&1, &fan);
            s.check_money();
        }
        assert_eq!(s.contract.guaranteed_refund_bps(&1), bps);

        let waiting = s.fans.last_unchecked();
        s.at_day(36);
        assert_eq!(s.contract.try_declare_default(&1, &waiting), Err(Ok(Error::TooEarly)));
        s.at_day(37);
        s.contract.declare_default(&1, &waiting);
        while !s.contract.default_batch(&1, &20) {
            s.check_money();
        }
        for (i, fan) in s.fans.iter().enumerate() {
            let paid = PURCHASE + FEE + APP_FEE;
            let back = if (i as u32) < completed { 0 } else { share + FEE + APP_FEE };
            assert_eq!(s.token.balance(&fan), FAN_START - paid + back);
        }
        s.contract.close_order(&1);
        s.check_money();
        assert_eq!(s.token.balance(&s.contract.address), 0);
        assert!(s.contract.organiser_record(&s.organiser).defaulted);
    }
}

#[test]
fn dispute_timeout_both_ways() {
    for delivered in [true, false] {
        let s = setup(5, 5, 0);
        s.lock_deposit();
        s.at_day(8);
        for fan in s.fans.iter() {
            s.track(&fan);
        }
        let disputed = s.fans.first_unchecked();
        for fan in s.fans.iter().skip(1) {
            s.contract.confirm_parcel(&1, &fan);
        }
        if delivered {
            s.contract.mark_delivered(&1, &vec![&s.env, disputed.clone()]);
        } else {
            assert_eq!(s.contract.try_open_dispute(&1, &disputed), Err(Ok(Error::TooEarly)));
            s.at_day(8 + 45);
        }
        s.contract.open_dispute(&1, &disputed);
        assert_eq!(s.contract.try_timeout_dispute(&1, &disputed), Err(Ok(Error::TooEarly)));
        s.at_day(8 + 45 + 14);
        s.contract.timeout_dispute(&1, &disputed);
        s.check_money();

        let paid = PURCHASE + FEE + APP_FEE;
        let expected = if delivered { FAN_START - paid } else { FAN_START };
        assert_eq!(s.token.balance(&disputed), expected);
        let completed = if delivered { 5 } else { 4 };
        assert_eq!(s.token.balance(&s.app_wallet), completed * APP_FEE);
        s.contract.close_order(&1);
        s.check_money();
        assert_eq!(s.token.balance(&s.contract.address), 0);
    }
}
