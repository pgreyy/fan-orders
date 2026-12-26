use super::*;
use soroban_sdk::{
    testutils::{Address as _, IssuerFlags, Ledger, StellarAssetIssuer},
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
    issuer: StellarAssetIssuer,
    contract: FanOrdersClient<'static>,
    token: TokenClient<'static>,
    organiser: Address,
    app_wallet: Address,
    fans: Vec<Address>,
    minted: i128,
}

fn terms(env: &Env, token: &Address, min_units: u32, price: i128, shipping: i128, fee: i128) -> Terms {
    Terms {
        token: token.clone(),
        items: vec![env, Item { price, group_shipping: shipping, max_quantity: 1_000 }],
        min_units,
        join_deadline: T0 + 7 * DAY,
        lock_deposit: 3 * DAY,
        ship_by: T0 + 30 * DAY,
        fee_per_unit: fee,
        max_postage: 5 * USDC,
    }
}

/// Opens an order with a 7 day join deadline and a 30 day ship-by date, and
/// lets `fan_count` fans join with one unit each.
fn setup(fan_count: u32, min_units: u32, largest_completed: i128) -> Setup {
    setup_with(fan_count, min_units, largest_completed, 1)
}

fn setup_with(fan_count: u32, min_units: u32, largest_completed: i128, completed_orders: u32) -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    // The test host also bills its own auth recording to this budget. Mainnet
    // resource limits per call are still enforced separately by the SDK.
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(T0);
    let registered = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let (issuer, asset) = (registered.issuer(), registered.address());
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
            1u64,
        ),
    );
    let contract = FanOrdersClient::new(&env, &id);
    contract.set_id_flag(&organiser, &(T0 + 365 * DAY));
    if largest_completed > 0 {
        let record = Record { completed_orders, largest_completed, defaulted: false };
        env.as_contract(&id, || write(&env, &DataKey::Record(organiser.clone()), &record));
    }
    mint.mint(&organiser, &BIG_START);
    contract.open_order(&organiser, &terms(&env, &asset, min_units, PRICE, SHIPPING, FEE));
    let mut fans = Vec::new(&env);
    for _ in 0..fan_count {
        let fan = Address::generate(&env);
        mint.mint(&fan, &FAN_START);
        contract.join(&1, &fan, &vec![&env, 1]);
        fans.push_back(fan);
    }
    let minted = BIG_START + FAN_START * fan_count as i128;
    let token = TokenClient::new(&env, &asset);
    let setup = Setup { env, issuer, contract, token, organiser, app_wallet, fans, minted };
    setup.check_money();
    setup
}

impl Setup {
    /// Money in = money out + money held, against real token balances.
    fn check_money(&self) {
        let held = self.token.balance(&self.contract.address);
        let (mut money_in, mut money_out) = (0, 0);
        for id in 1..=self.contract.last_order() {
            let order = self.contract.get_order(&id);
            money_in += order.money_in;
            money_out += order.money_out;
        }
        assert_eq!(money_in, money_out + held);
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
    // for an organiser with 0, 10 and 20 finished orders.
    for (finished, deposit, completed, share, bps) in [
        (0u32, 800, 0u32, 20 * USDC, 10_000),
        (10, 680, 0, 17 * USDC, 8_500),
        (20, 560, 0, 14 * USDC, 7_000),
        (20, 560, 12, 20 * USDC, 10_000),
    ] {
        let s = setup_with(40, 40, 400 * USDC, finished);
        s.lock_deposit();
        assert_eq!(s.contract.get_order(&1).deposit_left, deposit * USDC);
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

impl Setup {
    fn list(&self, fans: &[&Address]) -> Vec<Address> {
        let mut list = Vec::new(&self.env);
        for fan in fans {
            list.push_back((*fan).clone());
        }
        list
    }

    fn set_largest_completed(&self, largest_completed: i128) {
        let record = Record { completed_orders: 1, largest_completed, defaulted: false };
        self.env.as_contract(&self.contract.address, || {
            write(&self.env, &DataKey::Record(self.organiser.clone()), &record)
        });
    }

    fn balance(&self, address: &Address) -> i128 {
        self.token.balance(address)
    }

    fn outstanding(&self) -> u32 {
        self.contract.get_order(&1).postage_outstanding
    }
}

const PAID: i128 = PURCHASE + FEE + APP_FEE;

#[test]
fn limits() {
    // One cap for two open orders, at the 500 floor and at the 5,000 ceiling.
    let mut s = setup(0, 1, 0);
    let mint = StellarAssetClient::new(&s.env, &s.token.address);
    let open = |s: &Setup, price, shipping, fee| {
        s.contract.open_order(&s.organiser, &terms(&s.env, &s.token.address, 1, price, shipping, fee))
    };
    let second = open(&s, PRICE, SHIPPING, FEE);
    let mut buyers = Vec::new(&s.env);
    for _ in 0..4 {
        let buyer = Address::generate(&s.env);
        mint.mint(&buyer, &BIG_START);
        s.minted += BIG_START;
        s.fans.push_back(buyer.clone());
        buyers.push_back(buyer);
    }
    let buyer = |i: u32| buyers.get_unchecked(i);
    let join = |order: u64, i: u32, units: u32| s.contract.try_join(&order, &buyer(i), &vec![&s.env, units]);
    for (largest, cap) in [(100, 500), (249, 500), (400, 800), (2_500, 5_000), (4_000, 5_000)] {
        s.set_largest_completed(largest * USDC);
        assert_eq!(s.contract.organiser_cap(&s.organiser), cap * USDC);
    }
    s.set_largest_completed(100 * USDC);
    assert!(join(1, 0, 15).is_ok()); // 300
    assert_eq!(join(second, 1, 11), Err(Ok(Error::OverCap))); // 520 in total
    assert!(join(second, 1, 10).is_ok()); // 500 in total
    assert_eq!(join(1, 2, 1), Err(Ok(Error::OverCap)));
    s.set_largest_completed(4_000 * USDC);
    assert!(join(1, 2, 225).is_ok()); // 5,000 in total
    assert_eq!(join(second, 3, 1), Err(Ok(Error::OverCap)));
    assert_eq!(s.contract.organiser_open_purchase(&s.organiser), 5_000 * USDC);
    s.check_money();
    // A finished refund frees the cap again.
    s.at_day(10);
    assert_eq!(s.contract.refund_batch(&1, &20), Status::Refunded);
    assert_eq!(s.contract.organiser_open_purchase(&s.organiser), 200 * USDC);
    s.check_money();

    // (parcels, purchase money each, does the order count)
    for (parcels, each, counts) in [(4u32, 20, false), (5, 9, false), (5, 10, true)] {
        let s = setup(5, 6, 0);
        let id = open(&s, (each - 1) * USDC, USDC, USDC / 2);
        let fans = s.fans.slice(0..parcels);
        for fan in fans.iter() {
            s.contract.join(&id, &fan, &vec![&s.env, 1]);
        }
        s.at_day(7);
        s.contract.fund_deposit(&id, &s.organiser, &s.contract.deposit_needed_now(&id));
        for fan in fans.iter() {
            let hash = BytesN::from_array(&s.env, &[7; 32]);
            s.contract.submit_tracking(&id, &vec![&s.env, Tracking { fan: fan.clone(), hash }]);
            s.contract.confirm_parcel(&id, &fan);
        }
        s.contract.close_order(&id);
        s.check_money();
        let record = s.contract.organiser_record(&s.organiser);
        assert_eq!(record.completed_orders, counts as u32);
        assert_eq!(record.largest_completed, if counts { 50 * USDC } else { 0 });
        assert_eq!(s.contract.organiser_cap(&s.organiser), 500 * USDC);
    }
}

#[test]
fn abuse() {
    let s = setup(6, 6, 0);
    let fan = |i: u32| s.fans.get_unchecked(i);
    let postage = 3 * USDC;
    s.lock_deposit();
    s.at_day(8);
    let mut requests = Vec::new(&s.env);
    for i in 0..3 {
        requests.push_back(PostageRequest { fan: fan(i), amount: postage });
    }
    assert_eq!(s.contract.try_request_postage(&1, &requests), Err(Ok(Error::BoxNotConfirmed)));
    assert_eq!(s.contract.try_confirm_box(&1), Err(Ok(Error::NoBoxPhoto)));
    s.contract.record_box_photo(&1, &BytesN::from_array(&s.env, &[1; 32]));
    assert_eq!(s.contract.try_request_postage(&1, &requests), Err(Ok(Error::BoxNotConfirmed)));
    s.contract.confirm_box(&1);
    s.contract.request_postage(&1, &requests);
    s.contract.pay_postage(&1, &fan(0));
    s.contract.pay_postage(&1, &fan(1));
    s.contract.release_postage(&1, &s.list(&[&fan(0), &fan(1)]));
    s.track(&fan(0));
    s.track(&fan(1));
    assert_eq!(s.outstanding(), 0);
    s.check_money();

    // Fake tracking goes back to waiting. New tracking releases no postage twice.
    let organiser_before = s.balance(&s.organiser);
    for _ in 0..2 {
        s.contract.reject_tracking(&1, &s.list(&[&fan(0)]));
        assert_eq!(s.outstanding(), 1);
        let record = s.contract.get_fan(&1, &fan(0));
        assert_eq!((record.parcel, record.tracking_hash, record.tracked_at), (Parcel::Waiting, None, 0));
        s.track(&fan(0));
        assert_eq!(s.outstanding(), 0);
    }
    s.contract.reject_tracking(&1, &s.list(&[&fan(0)]));
    assert_eq!(s.balance(&s.organiser), organiser_before);
    s.check_money();

    // Fan 2 never paid postage and is no longer protected. Fan 0 is.
    s.at_day(37);
    assert_eq!(s.contract.try_pay_postage(&1, &fan(2)), Err(Ok(Error::TooLate)));
    assert_eq!(s.contract.try_declare_default(&1, &fan(2)), Err(Ok(Error::NotProtected)));
    s.contract.declare_default(&1, &fan(0));
    while !s.contract.default_batch(&1, &20) {}
    s.check_money();
    // Deposit of 120 for five protected fans: all their purchase money.
    let share = PURCHASE;
    assert_eq!(s.balance(&fan(0)), FAN_START - PAID - postage + share + FEE + APP_FEE);
    assert_eq!(s.balance(&fan(2)), FAN_START - PURCHASE);
    assert_eq!(s.contract.get_fan(&1, &fan(2)).parcel, Parcel::Lapsed);
    for i in 3..6 {
        assert_eq!(s.balance(&fan(i)), FAN_START - PURCHASE + share);
    }
    // After the default a rejected parcel is refunded right away.
    s.contract.reject_tracking(&1, &s.list(&[&fan(1)]));
    assert_eq!(s.balance(&fan(1)), s.balance(&fan(0)));
    s.contract.close_order(&1);
    s.check_money();
    assert_eq!(s.balance(&s.contract.address), 0);
}

#[test]
fn refunds() {
    // One fan leaves, then the deposit is only partly funded.
    let s = setup(6, 5, 0);
    s.contract.leave(&1, &s.fans.first_unchecked());
    assert_eq!(s.balance(&s.fans.first_unchecked()), FAN_START);
    assert_eq!(s.contract.organiser_open_purchase(&s.organiser), 100 * USDC);
    s.check_money();
    s.at_day(7);
    s.contract.fund_deposit(&1, &s.organiser, &(10 * USDC));
    assert_eq!(s.contract.try_refund_batch(&1, &20), Err(Ok(Error::TooEarly)));
    s.at_day(10);
    assert_eq!(s.contract.refund_batch(&1, &20), Status::Refunded);
    let everyone_whole = |s: &Setup| {
        s.check_money();
        for fan in s.fans.iter() {
            assert_eq!(s.balance(&fan), FAN_START);
        }
        assert_eq!(s.balance(&s.organiser), BIG_START);
        assert_eq!(s.balance(&s.contract.address), 0);
        assert_eq!(s.contract.organiser_open_purchase(&s.organiser), 0);
    };
    everyone_whole(&s);

    // Cancelled after half of the group shipping was returned.
    let s = setup(5, 5, 0);
    s.lock_deposit();
    s.contract.return_shipping(&1, &(5 * USDC));
    let first = s.fans.first_unchecked();
    s.contract.pay_shipping(&1, &s.list(&[&first]));
    assert_eq!(s.balance(&first), FAN_START - PAID + USDC);
    s.check_money();
    assert_eq!(s.contract.cancel_order(&1), 95 * USDC);
    s.check_money();
    assert_eq!(s.contract.refund_batch(&1, &20), Status::Refunded);
    everyone_whole(&s);
}

#[test]
fn time_rules() {
    let s = setup(5, 5, 0);
    let fan = |i: u32| s.fans.get_unchecked(i);
    s.lock_deposit();
    let ship_by = T0 + 60 * DAY;
    assert_eq!(s.contract.try_propose_extension(&1, &(ship_by + 1)), Err(Ok(Error::BadTerms)));
    s.contract.propose_extension(&1, &ship_by);
    assert!(!s.contract.approve_extension(&1, &fan(0)));
    assert!(!s.contract.approve_extension(&1, &fan(1)));
    assert!(s.contract.approve_extension(&1, &fan(2)));
    assert_eq!(s.contract.get_order(&1).terms.ship_by, ship_by);
    s.at_day(37);
    assert_eq!(s.contract.try_declare_default(&1, &fan(0)), Err(Ok(Error::TooEarly)));

    s.at_day(40);
    for fan in s.fans.iter() {
        s.track(&fan);
    }
    for i in 2..5 {
        s.contract.confirm_parcel(&1, &fan(i));
    }
    // Fan 0: completes 7 days after delivery.
    s.contract.mark_delivered(&1, &s.list(&[&fan(0)]));
    s.at_day(46);
    assert_eq!(s.contract.try_complete_parcel(&1, &fan(0)), Err(Ok(Error::TooEarly)));
    s.at_day(47);
    s.contract.complete_parcel(&1, &fan(0));
    assert_eq!(s.balance(&fan(0)), FAN_START - PAID);
    s.check_money();
    // Fan 1: never marked delivered, refunded 90 days after tracking.
    s.at_day(129);
    assert_eq!(s.contract.try_refund_undelivered(&1, &fan(1)), Err(Ok(Error::TooEarly)));
    s.at_day(130);
    assert_eq!(s.contract.try_complete_parcel(&1, &fan(1)), Err(Ok(Error::TooEarly)));
    assert_eq!(s.contract.try_mark_delivered(&1, &s.list(&[&fan(1)])), Err(Ok(Error::TooLate)));
    s.contract.refund_undelivered(&1, &fan(1));
    assert_eq!(s.balance(&fan(1)), FAN_START);
    s.contract.close_order(&1);
    s.check_money();
    assert_eq!(s.balance(&s.contract.address), 0);
}

#[test]
fn date_limits_and_refused_payment() {
    // Join deadline at most 60 days away, ship-by at most 180 days after it.
    let s = setup(3, 5, 0);
    let open = |join_deadline: u64, ship_by: u64| {
        let mut terms = terms(&s.env, &s.token.address, 1, PRICE, SHIPPING, FEE);
        terms.join_deadline = join_deadline;
        terms.ship_by = ship_by;
        s.contract.try_open_order(&s.organiser, &terms)
    };
    let (last_join, last_ship) = (T0 + 60 * DAY, T0 + 240 * DAY);
    assert_eq!(open(last_join + 1, last_ship), Err(Ok(Error::BadTerms)));
    assert_eq!(open(last_join, last_ship + 1), Err(Ok(Error::BadTerms)));
    assert_eq!(open(last_join, last_ship), Ok(Ok(2)));

    // The token refuses to pay one fan. The others are refunded all the same.
    let asset = StellarAssetClient::new(&s.env, &s.token.address);
    let blocked = s.fans.get_unchecked(1);
    s.issuer.set_flag(IssuerFlags::RevocableFlag);
    asset.set_authorized(&blocked, &false);
    s.at_day(7);
    assert_eq!(s.contract.refund_batch(&1, &20), Status::Refunded);
    for i in [0, 2] {
        assert_eq!(s.balance(&s.fans.get_unchecked(i)), FAN_START);
    }
    assert_eq!(s.balance(&blocked), FAN_START - PAID);
    // Money in = money sent out + money held, where the held part is the credit.
    let order = s.contract.get_order(&1);
    assert_eq!(s.contract.credit_of(&s.token.address, &blocked), PAID);
    assert_eq!(s.balance(&s.contract.address), PAID);
    assert_eq!((order.money_in, order.money_out), (3 * PAID, 3 * PAID));

    // Still refused: nothing is lost. Accepted again: paid once, and only once.
    assert!(s.contract.try_claim_credit(&s.token.address, &blocked).is_err());
    assert_eq!(s.contract.credit_of(&s.token.address, &blocked), PAID);
    asset.set_authorized(&blocked, &true);
    assert_eq!(s.contract.claim_credit(&s.token.address, &blocked), PAID);
    assert_eq!(s.balance(&blocked), FAN_START);
    let again = s.contract.try_claim_credit(&s.token.address, &blocked);
    assert_eq!(again, Err(Ok(Error::NothingToPay)));
    s.check_money();
    assert_eq!(s.balance(&s.contract.address), 0);
}

#[test]
fn deposit_ladder() {
    let s = setup(0, 1, 0);
    for (completed_orders, bps) in [(0, 10_000), (9, 10_000), (10, 8_500), (19, 8_500), (20, 7_000), (500, 7_000)] {
        let record = Record { completed_orders, largest_completed: 0, defaulted: false };
        s.env.as_contract(&s.contract.address, || {
            write(&s.env, &DataKey::Record(s.organiser.clone()), &record)
        });
        let id = s.contract.open_order(
            &s.organiser,
            &terms(&s.env, &s.token.address, 1, PRICE, SHIPPING, FEE),
        );
        assert_eq!(s.contract.get_order(&id).deposit_bps, bps);
    }
}

/// 40 fans, a deposit of 800 and two backers with 120 and 80, together 25%.
fn backed() -> (Setup, Address, Address) {
    let mut s = setup_with(40, 40, 400 * USDC, 0);
    let mut backer = || {
        let address = Address::generate(&s.env);
        StellarAssetClient::new(&s.env, &s.token.address).mint(&address, &(500 * USDC));
        s.minted += 500 * USDC;
        s.fans.push_back(address.clone());
        address
    };
    let (one, two) = (backer(), backer());
    s.at_day(7);
    let fund = |from: &Address, amount: i128| s.contract.try_fund_deposit(&1, from, &(amount * USDC));
    assert_eq!(fund(&one, 39), Err(Ok(Error::BadAmount))); // less than 5%
    assert_eq!(fund(&one, 201), Err(Ok(Error::BackersOverLimit)));
    assert_eq!(fund(&one, 120), Ok(Ok(Status::Open)));
    assert_eq!(fund(&two, 81), Err(Ok(Error::BackersOverLimit)));
    assert_eq!(fund(&two, 80), Ok(Ok(Status::Open)));
    assert_eq!(fund(&one, 40), Err(Ok(Error::BackersOverLimit)));
    assert_eq!(fund(&s.organiser, 600), Ok(Ok(Status::Active)));
    assert_eq!(s.balance(&s.organiser), BIG_START + 200 * USDC);
    s.check_money();
    (s, one, two)
}

#[test]
fn backers_are_paid_when_it_ends_well() {
    let (s, one, two) = backed();
    for fan in s.fans.iter().take(40) {
        s.track(&fan);
        s.contract.confirm_parcel(&1, &fan);
    }
    s.contract.close_order(&1);
    s.check_money();
    // Fees of 80. Backers cover a quarter, so they earn 60% x 25% = 12, split 3 to 2.
    assert_eq!(s.balance(&one), 500 * USDC + 72 * USDC / 10);
    assert_eq!(s.balance(&two), 500 * USDC + 48 * USDC / 10);
    assert_eq!(s.balance(&s.organiser), BIG_START + 800 * USDC + 68 * USDC);
    assert_eq!(s.balance(&s.app_wallet), 16 * USDC);
    assert_eq!(s.balance(&s.contract.address), 0);
}

#[test]
fn backers_lose_when_the_organiser_vanishes() {
    // (parcels completed of 40, what is left of the backers' 200, their part of the fees)
    for (completed, left, rewards) in [(0u32, 0, 0), (4, 80 * USDC, 12 * USDC / 10), (12, 200 * USDC, 36 * USDC / 10)] {
        let (s, one, two) = backed();
        for fan in s.fans.iter().take(completed as usize) {
            s.track(&fan);
            s.contract.confirm_parcel(&1, &fan);
        }
        s.at_day(37);
        s.contract.declare_default(&1, &s.fans.get_unchecked(39));
        while !s.contract.default_batch(&1, &20) {}
        for fan in s.fans.iter().take(40).skip(completed as usize) {
            assert_eq!(s.balance(&fan), FAN_START);
        }
        s.contract.close_order(&1);
        s.check_money();
        assert_eq!(s.balance(&one), 380 * USDC + (left + rewards) * 3 / 5);
        assert_eq!(s.balance(&two), 420 * USDC + (left + rewards) * 2 / 5);
        for (backer, start) in s.contract.get_backers(&1).iter().zip([380 * USDC, 420 * USDC]) {
            assert_eq!(backer.paid, s.balance(&backer.address) - start);
        }
        assert_eq!(s.balance(&s.contract.address), 0);
    }
}

#[test]
fn each_order_has_its_own_time_to_lock() {
    let s = setup(0, 1, 0);
    let mint = StellarAssetClient::new(&s.env, &s.token.address);
    let open = |lock_deposit: u64, ship_by: u64| {
        let mut terms = terms(&s.env, &s.token.address, 1, PRICE, SHIPPING, FEE);
        (terms.lock_deposit, terms.ship_by) = (lock_deposit, ship_by);
        s.contract.try_open_order(&s.organiser, &terms)
    };
    let late = T0 + 100 * DAY;
    assert_eq!(open(3 * DAY - 1, late), Err(Ok(Error::BadTerms)));
    assert_eq!(open(60 * DAY + 1, late), Err(Ok(Error::BadTerms)));
    assert_eq!(open(60 * DAY, T0 + 67 * DAY), Err(Ok(Error::BadTerms)));
    assert_eq!(open(60 * DAY, late), Ok(Ok(2)));
    assert_eq!(open(60 * DAY, late), Ok(Ok(3)));
    let (fan, backer) = (Address::generate(&s.env), Address::generate(&s.env));
    for person in [&fan, &backer] {
        mint.mint(person, &FAN_START);
    }
    for id in [1, 2, 3] {
        s.contract.join(&id, &fan, &vec![&s.env, 1]);
    }
    assert_eq!(s.contract.try_fund_deposit(&2, &backer, &(5 * USDC)), Err(Ok(Error::TooEarly)));
    s.at_day(10);
    // Three days are over for the first order, while the others still take backers.
    assert_eq!(s.contract.try_fund_deposit(&1, &backer, &(5 * USDC)), Err(Ok(Error::TooLate)));
    assert_eq!(s.contract.refund_batch(&1, &20), Status::Refunded);
    assert_eq!(s.contract.try_refund_batch(&2, &20), Err(Ok(Error::TooEarly)));
    for id in [2, 3] {
        s.contract.fund_deposit(&id, &backer, &(5 * USDC));
    }
    s.env.ledger().set_timestamp(T0 + 67 * DAY - 1);
    assert_eq!(s.contract.fund_deposit(&2, &s.organiser, &(15 * USDC)), Status::Active);
    // Nobody completed the last one: the fan and the backer get everything back.
    s.at_day(67);
    assert_eq!(s.contract.try_fund_deposit(&3, &s.organiser, &(15 * USDC)), Err(Ok(Error::TooLate)));
    assert_eq!(s.contract.refund_batch(&3, &20), Status::Refunded);
    assert_eq!(s.balance(&backer), FAN_START - 5 * USDC);
    assert_eq!(s.balance(&fan), FAN_START - PAID);
    assert_eq!(s.contract.get_backers(&3).first_unchecked().paid, 5 * USDC);
    assert_eq!(s.contract.get_backers(&2).first_unchecked().paid, 0);
}

#[test]
fn order_numbers_start_where_they_are_told_to() {
    let s = setup(0, 1, 0);
    let config = s.contract.get_config();
    let next = |first: u64| {
        let args = (config.attestor.clone(), config.resolver.clone(), config.app_wallet.clone(),
            config.tokens.clone(), config.windows.clone(), first);
        FanOrdersClient::new(&s.env, &s.env.register(FanOrders, args))
    };
    let contract = next(1001);
    contract.set_id_flag(&s.organiser, &(T0 + DAY));
    let terms = terms(&s.env, &s.token.address, 1, PRICE, SHIPPING, FEE);
    assert_eq!(contract.open_order(&s.organiser, &terms), 1001);
    assert_eq!(contract.open_order(&s.organiser, &terms), 1002);
    assert_eq!(contract.last_order(), 1002);
    assert_eq!(contract.try_get_order(&1), Err(Ok(Error::OrderNotFound)));
}
