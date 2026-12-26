//! Fan group orders with an organiser deposit.
//!
//! The shop never joins. The organiser locks a deposit before touching the
//! purchase money, so every fan has a guaranteed minimum refund.
//! There is no upgrade function and no function that lets an admin move funds.
#![no_std]

mod events;
mod store;
mod types;

#[cfg(test)]
mod test;

use events::*;
use soroban_sdk::{contract, contractimpl, token::TokenClient, Address, BytesN, Env, Vec};
use store::*;
pub use types::*;

const BPS: i128 = 10_000;
const USDC: i128 = 10_000_000;
const MIN_CAP: i128 = 500 * USDC;
const MAX_CAP: i128 = 5_000 * USDC;
/// What an order must have completed to count towards the organiser's record.
const RECORD_MIN_PARCELS: u32 = 5;
const RECORD_MIN_PURCHASE: i128 = 50 * USDC;
const DAY: u64 = 86_400;
const MAX_JOIN_TIME: u64 = 60 * DAY;
/// Longest time an order can give its organiser and backers to lock the deposit.
const MAX_LOCK_TIME: u64 = 60 * DAY;
const MAX_SHIP_TIME: u64 = 180 * DAY;
const MAX_ITEMS: u32 = 8;
const MAX_FANS: u32 = 200;
const MAX_BACKERS: u32 = 10;
const MAX_BATCH: u32 = 20;
const POSTAGE_BATCH: u32 = 10;
const MAX_ORGANISER_FEE_BPS: i128 = 1_500;
const APP_FEE_BPS: i128 = 200;
/// Backers share 60% of the organiser's fee, scaled by the part of the deposit they cover.
const BACKER_FEE_BPS: i128 = 6_000;
/// Backers together cover at most 25% of a deposit.
const MAX_BACKING_BPS: i128 = 2_500;
/// A backer must put in at least 5% of the deposit, or all that is left.
const MIN_BACKING_BPS: i128 = 500;

#[contract]
pub struct FanOrders;

#[contractimpl]
impl FanOrders {
    pub fn __constructor(
        env: Env,
        attestor: Address,
        resolver: Address,
        app_wallet: Address,
        tokens: Vec<Address>,
        windows: Windows,
        first_order: u64,
    ) -> Result<(), Error> {
        if tokens.is_empty()
            || first_order == 0
            || windows.lock_deposit > MAX_LOCK_TIME
            || windows.dispute_from >= windows.undelivered_refund
        {
            return Err(Error::BadConfig);
        }
        for token in tokens.iter() {
            if TokenClient::new(&env, &token).decimals() != 7 {
                return Err(Error::BadConfig);
            }
        }
        let demo_windows = windows != Windows::standard();
        let config = Config { attestor, resolver, app_wallet, tokens, windows, demo_windows };
        env.storage().instance().set(&DataKey::Config, &config);
        env.storage().instance().set(&DataKey::LastOrder, &(first_order - 1));
        Ok(())
    }

    // ---- Opening and joining ----

    /// Attestor only. Stores a flag and expiry, no personal data. Zero revokes.
    pub fn set_id_flag(env: Env, organiser: Address, valid_until: u64) {
        config(&env).attestor.require_auth();
        write(&env, &DataKey::IdFlag(organiser.clone()), &valid_until);
        IdFlagSet { organiser, valid_until }.publish(&env);
    }

    pub fn open_order(env: Env, organiser: Address, terms: Terms) -> Result<u64, Error> {
        organiser.require_auth();
        let config = config(&env);
        let now = env.ledger().timestamp();
        let record = record(&env, &organiser);
        if record.defaulted {
            return Err(Error::OrganiserDefaulted);
        }
        if Self::id_flag(env.clone(), organiser.clone()) <= now {
            return Err(Error::NoValidId);
        }
        if !config.tokens.contains(&terms.token) {
            return Err(Error::TokenNotAllowed);
        }
        if terms.items.is_empty()
            || terms.items.len() > MAX_ITEMS
            || terms.min_units == 0
            || terms.fee_per_unit < 0
            || terms.max_postage < 0
            || terms.join_deadline <= now
            || terms.join_deadline - now > MAX_JOIN_TIME
            || terms.lock_deposit < config.windows.lock_deposit
            || terms.lock_deposit > MAX_LOCK_TIME
            || terms.ship_by <= terms.join_deadline + terms.lock_deposit
            || terms.ship_by - terms.join_deadline > MAX_SHIP_TIME
        {
            return Err(Error::BadTerms);
        }
        let cap = Self::cap_for(&record);
        let mut sold = Vec::new(&env);
        let mut available: u64 = 0;
        for item in terms.items.iter() {
            if item.price <= 0
                || item.group_shipping < 0
                || item.max_quantity == 0
                || item.price > cap
                || item.group_shipping > cap
            {
                return Err(Error::BadTerms);
            }
            // Checked per item, so no mix of items can go over the limit.
            if terms.fee_per_unit * BPS > (item.price + item.group_shipping) * MAX_ORGANISER_FEE_BPS {
                return Err(Error::FeeTooHigh);
            }
            available += item.max_quantity as u64;
            sold.push_back(0);
        }
        if available < terms.min_units as u64 {
            return Err(Error::BadTerms);
        }

        let id: u64 = Self::last_order(env.clone()) + 1;
        env.storage().instance().set(&DataKey::LastOrder, &id);
        let deposit_bps = match record.completed_orders {
            0..=9 => 10_000,
            10..=19 => 8_500,
            _ => 7_000,
        };
        let order = Order {
            organiser: organiser.clone(),
            terms,
            status: Status::Open,
            deposit_bps,
            sold,
            units: 0,
            purchase: 0,
            shipping: 0,
            shipping_returned: 0,
            deposit_required: 0,
            organiser_deposit: 0,
            backer_deposit: 0,
            deposit_left: 0,
            waiting_purchase: 0,
            unsettled: 0,
            settled: 0,
            tracked: 0,
            postage_outstanding: 0,
            postage_released: 0,
            backer_rewards: 0,
            completed_purchase: 0,
            completed_parcels: 0,
            money_in: 0,
            money_out: 0,
            cursor: 0,
            refund_reason: RefundReason::None,
            defaulted_at: 0,
            default_scanning: false,
            receipt_hash: None,
            box_photo_hash: None,
            box_confirmed: false,
            extension: Extension { new_ship_by: 0, approved_units: 0, granted: false },
        };
        save_order(&env, id, &order);
        OrderOpened { order: id, organiser, cap, deposit_bps }.publish(&env);
        Ok(id)
    }

    /// A fan joins with one quantity per item and pays everything up front.
    pub fn join(env: Env, order_id: u64, fan: Address, quantities: Vec<u32>) -> Result<(), Error> {
        fan.require_auth();
        let mut order = order(&env, order_id)?;
        if order.status != Status::Open || env.ledger().timestamp() >= order.terms.join_deadline {
            return Err(Error::JoiningClosed);
        }
        if fan == order.organiser {
            return Err(Error::OrganiserCannotJoin);
        }
        let mut list = fans(&env, order_id);
        if list.contains(&fan) {
            return Err(Error::AlreadyJoined);
        }
        if list.len() >= MAX_FANS {
            return Err(Error::OrderFull);
        }
        let quote = Self::price(&order, &quantities)?;
        for (i, quantity) in quantities.iter().enumerate() {
            let i = i as u32;
            let sold = order.sold.get_unchecked(i) + quantity;
            if sold > order.terms.items.get_unchecked(i).max_quantity {
                return Err(Error::BadQuantity);
            }
            order.sold.set(i, sold);
        }
        order.units += quote.units;
        order.purchase += quote.purchase;
        order.shipping += quote.shipping;
        // The cap covers all of the organiser's orders that are still running.
        change_open_purchase(&env, &order.organiser, quote.purchase);
        if open_purchase(&env, &order.organiser) > Self::cap_for(&record(&env, &order.organiser)) {
            return Err(Error::OverCap);
        }
        take(&env, &mut order, &fan, quote.total);
        list.push_back(fan.clone());
        write(&env, &DataKey::Fans(order_id), &list);
        save_fan(
            &env,
            order_id,
            &fan,
            &Fan {
                quantities,
                units: quote.units,
                purchase: quote.purchase,
                shipping: quote.shipping,
                organiser_fee: quote.organiser_fee,
                app_fee: quote.app_fee,
                shipping_received: 0,
                postage: 0,
                postage_requested_at: 0,
                postage_paid: false,
                postage_released: false,
                parcel: Parcel::Waiting,
                tracking_hash: None,
                tracked_at: 0,
                delivered_at: 0,
                disputed_at: 0,
                approved_extension: false,
                refunded: 0,
            },
        );
        save_order(&env, order_id, &order);
        Joined { order: order_id, fan, units: quote.units, paid: quote.total }.publish(&env);
        Ok(())
    }

    /// Full refund for a fan who changes their mind before the join deadline.
    pub fn leave(env: Env, order_id: u64, fan: Address) -> Result<(), Error> {
        fan.require_auth();
        let mut order = order(&env, order_id)?;
        if order.status != Status::Open || env.ledger().timestamp() >= order.terms.join_deadline {
            return Err(Error::JoiningClosed);
        }
        let record = store::fan(&env, order_id, &fan)?;
        for (i, quantity) in record.quantities.iter().enumerate() {
            let i = i as u32;
            order.sold.set(i, order.sold.get_unchecked(i) - quantity);
        }
        order.units -= record.units;
        order.purchase -= record.purchase;
        order.shipping -= record.shipping;
        change_open_purchase(&env, &order.organiser, -record.purchase);
        let refund = record.purchase + record.organiser_fee + record.app_fee;
        let mut list = fans(&env, order_id);
        if let Some(i) = list.first_index_of(&fan) {
            list.remove(i);
        }
        write(&env, &DataKey::Fans(order_id), &list);
        env.storage().persistent().remove(&DataKey::Fan(order_id, fan.clone()));
        pay(&env, &mut order, &fan, refund)?;
        save_order(&env, order_id, &order);
        Left { order: order_id, fan, refunded: refund }.publish(&env);
        Ok(())
    }

    // ---- Full refunds ----

    /// Anyone. Refunds up to `limit` fans when the minimum was missed, when the
    /// deposit was not locked in time, or after a cancellation. Call again until
    /// the order status is Refunded.
    pub fn refund_batch(env: Env, order_id: u64, limit: u32) -> Result<Status, Error> {
        Self::check_batch(limit)?;
        let mut order = order(&env, order_id)?;
        let now = env.ledger().timestamp();
        if order.status == Status::Open {
            if now < order.terms.join_deadline {
                return Err(Error::TooEarly);
            }
            order.refund_reason = if order.units < order.terms.min_units {
                RefundReason::MinimumMissed
            } else if now >= order.terms.join_deadline + order.terms.lock_deposit {
                RefundReason::DepositMissed
            } else {
                return Err(Error::TooEarly);
            };
            order.status = Status::Refunding;
            RefundsStarted { order: order_id, reason: order.refund_reason }.publish(&env);
        } else if order.status != Status::Refunding {
            return Err(Error::WrongStatus);
        }

        let list = fans(&env, order_id);
        let end = list.len().min(order.cursor + limit);
        while order.cursor < end {
            let address = list.get_unchecked(order.cursor);
            let mut fan = store::fan(&env, order_id, &address)?;
            let mut amount = Self::net_purchase(&order, &fan)
                + Self::collect_shipping(&order, &mut fan)
                + Self::collect_fees(&mut fan);
            if fan.postage_paid {
                amount += fan.postage;
            }
            fan.parcel = Parcel::Refunded;
            fan.refunded += amount;
            pay(&env, &mut order, &address, amount)?;
            save_fan(&env, order_id, &address, &fan);
            FanRefunded { order: order_id, fan: address, amount }.publish(&env);
            order.cursor += 1;
        }
        if order.cursor == list.len() {
            let mut list = backers(&env, order_id);
            for (i, mut backer) in list.clone().iter().enumerate() {
                pay(&env, &mut order, &backer.address, backer.amount)?;
                backer.paid = backer.amount;
                list.set(i as u32, backer);
            }
            write(&env, &DataKey::Backers(order_id), &list);
            Self::pay_rest_to_organiser(&env, &mut order)?;
            order.status = Status::Refunded;
            change_open_purchase(&env, &order.organiser, -order.purchase);
            RefundsFinished { order: order_id }.publish(&env);
        }
        save_order(&env, order_id, &order);
        Ok(order.status)
    }

    // ---- Deposit ----

    /// The organiser or a backer adds to the deposit. When it is complete, the
    /// purchase money goes to the organiser in the same transaction.
    pub fn fund_deposit(env: Env, order_id: u64, from: Address, amount: i128) -> Result<Status, Error> {
        from.require_auth();
        let mut order = order(&env, order_id)?;
        let now = env.ledger().timestamp();
        if order.status != Status::Open {
            return Err(Error::WrongStatus);
        }
        if now < order.terms.join_deadline {
            return Err(Error::TooEarly);
        }
        if now >= order.terms.join_deadline + order.terms.lock_deposit {
            return Err(Error::TooLate);
        }
        if order.units < order.terms.min_units {
            return Err(Error::MinimumNotMet);
        }
        if record(&env, &order.organiser).defaulted {
            return Err(Error::OrganiserDefaulted);
        }
        order.deposit_required = Self::deposit_needed(&order);
        let missing = order.deposit_required - order.organiser_deposit - order.backer_deposit;
        if amount <= 0 || amount > missing {
            return Err(Error::BadAmount);
        }
        if from == order.organiser {
            order.organiser_deposit += amount;
        } else {
            order.backer_deposit += amount;
            if order.backer_deposit * BPS > order.deposit_required * MAX_BACKING_BPS {
                return Err(Error::BackersOverLimit);
            }
            if amount * BPS < order.deposit_required * MIN_BACKING_BPS && amount != missing {
                return Err(Error::BadAmount);
            }
            Self::add_backer(&env, order_id, &from, amount)?;
        }
        take(&env, &mut order, &from, amount);
        DepositFunded { order: order_id, from, amount }.publish(&env);

        if amount == missing {
            order.status = Status::Active;
            order.deposit_left = order.deposit_required;
            order.waiting_purchase = order.purchase;
            order.unsettled = fans(&env, order_id).len();
            let (organiser, purchase) = (order.organiser.clone(), order.purchase);
            pay(&env, &mut order, &organiser, purchase)?;
            PurchaseReleased { order: order_id, deposit: order.deposit_required, purchase }.publish(&env);
        }
        save_order(&env, order_id, &order);
        Ok(order.status)
    }

    // ---- Proof hashes. These never release money. ----

    pub fn record_receipt(env: Env, order_id: u64, hash: BytesN<32>) -> Result<(), Error> {
        let mut order = Self::active_for_organiser(&env, order_id)?;
        order.receipt_hash = Some(hash.clone());
        save_order(&env, order_id, &order);
        ReceiptRecorded { order: order_id, hash }.publish(&env);
        Ok(())
    }

    /// A new photo has to be confirmed again.
    pub fn record_box_photo(env: Env, order_id: u64, hash: BytesN<32>) -> Result<(), Error> {
        let mut order = Self::active_for_organiser(&env, order_id)?;
        order.box_photo_hash = Some(hash.clone());
        order.box_confirmed = false;
        save_order(&env, order_id, &order);
        BoxPhotoRecorded { order: order_id, hash }.publish(&env);
        Ok(())
    }

    /// Attestor only. Confirms the box behind the recorded photo hash arrived.
    /// Home postage can be requested from then on.
    pub fn confirm_box(env: Env, order_id: u64) -> Result<(), Error> {
        config(&env).attestor.require_auth();
        let mut order = Self::active(&env, order_id)?;
        let hash = order.box_photo_hash.clone().ok_or(Error::NoBoxPhoto)?;
        order.box_confirmed = true;
        save_order(&env, order_id, &order);
        BoxConfirmed { order: order_id, hash }.publish(&env);
        Ok(())
    }

    // ---- Unused group shipping ----

    /// The organiser gives back unused group shipping. It has to happen before
    /// the first parcel is posted or settled, so every fan gets a fair part.
    pub fn return_shipping(env: Env, order_id: u64, amount: i128) -> Result<(), Error> {
        let mut order = Self::active_for_organiser(&env, order_id)?;
        if order.tracked > 0 || order.settled > 0 {
            return Err(Error::AlreadyPosting);
        }
        if amount <= 0 || amount > order.shipping - order.shipping_returned {
            return Err(Error::BadAmount);
        }
        let organiser = order.organiser.clone();
        take(&env, &mut order, &organiser, amount);
        order.shipping_returned += amount;
        order.waiting_purchase -= amount;
        save_order(&env, order_id, &order);
        ShippingReturned { order: order_id, amount }.publish(&env);
        Ok(())
    }

    /// Anyone. Pays fans their part of returned group shipping. Fans who are not
    /// paid here get it automatically when their parcel settles.
    pub fn pay_shipping(env: Env, order_id: u64, fans: Vec<Address>) -> Result<(), Error> {
        Self::check_batch(fans.len())?;
        let mut order = order(&env, order_id)?;
        if order.status != Status::Active && order.status != Status::Defaulted {
            return Err(Error::WrongStatus);
        }
        for address in fans.iter() {
            let mut fan = store::fan(&env, order_id, &address)?;
            let amount = Self::collect_shipping(&order, &mut fan);
            if amount > 0 {
                pay(&env, &mut order, &address, amount)?;
                save_fan(&env, order_id, &address, &fan);
                ShippingPaid { order: order_id, fan: address, amount }.publish(&env);
            }
        }
        save_order(&env, order_id, &order);
        Ok(())
    }

    // ---- Home postage ----

    pub fn request_postage(env: Env, order_id: u64, requests: Vec<PostageRequest>) -> Result<(), Error> {
        Self::check_batch(requests.len())?;
        let order = Self::active_for_organiser(&env, order_id)?;
        if !order.box_confirmed {
            return Err(Error::BoxNotConfirmed);
        }
        for request in requests.iter() {
            let mut fan = store::fan(&env, order_id, &request.fan)?;
            if fan.parcel != Parcel::Waiting {
                return Err(Error::ParcelNotWaiting);
            }
            if fan.postage_requested_at != 0 {
                return Err(Error::PostageAlreadyRequested);
            }
            if request.amount <= 0 || request.amount > order.terms.max_postage {
                return Err(Error::BadAmount);
            }
            fan.postage = request.amount;
            fan.postage_requested_at = env.ledger().timestamp();
            save_fan(&env, order_id, &request.fan, &fan);
            PostageRequested { order: order_id, fan: request.fan, amount: request.amount }.publish(&env);
        }
        Ok(())
    }

    pub fn pay_postage(env: Env, order_id: u64, fan: Address) -> Result<(), Error> {
        fan.require_auth();
        let mut order = Self::active(&env, order_id)?;
        let mut record = store::fan(&env, order_id, &fan)?;
        if record.parcel != Parcel::Waiting || record.postage_requested_at == 0 || record.postage_paid {
            return Err(Error::PostageNotDue);
        }
        if Self::has_lapsed(&env, &record, env.ledger().timestamp()) {
            return Err(Error::TooLate);
        }
        record.postage_paid = true;
        take(&env, &mut order, &fan, record.postage);
        save_fan(&env, order_id, &fan, &record);
        save_order(&env, order_id, &order);
        PostagePaid { order: order_id, fan, amount: record.postage }.publish(&env);
        Ok(())
    }

    /// Releases paid postage for up to 10 parcels. The next batch unlocks when
    /// every parcel of the previous batch has tracking.
    pub fn release_postage(env: Env, order_id: u64, fans: Vec<Address>) -> Result<i128, Error> {
        if fans.is_empty() || fans.len() > POSTAGE_BATCH {
            return Err(Error::BadBatch);
        }
        let mut order = Self::active_for_organiser(&env, order_id)?;
        if order.postage_outstanding > 0 {
            return Err(Error::PostageBatchLocked);
        }
        let mut total = 0;
        for address in fans.iter() {
            let mut fan = store::fan(&env, order_id, &address)?;
            if fan.parcel != Parcel::Waiting {
                return Err(Error::ParcelNotWaiting);
            }
            if !fan.postage_paid || fan.postage_released {
                return Err(Error::PostageNotPaid);
            }
            fan.postage_released = true;
            total += fan.postage;
            save_fan(&env, order_id, &address, &fan);
        }
        order.postage_outstanding = fans.len();
        order.postage_released += total;
        let organiser = order.organiser.clone();
        pay(&env, &mut order, &organiser, total)?;
        save_order(&env, order_id, &order);
        PostageReleased { order: order_id, parcels: fans.len(), amount: total }.publish(&env);
        Ok(total)
    }

    /// Anyone. Settles a parcel whose fan did not pay postage in time. The fan
    /// loses protection for the purchase money and gets the locked fees back,
    /// because fees are only earned by completed parcels.
    pub fn lapse_parcel(env: Env, order_id: u64, fan: Address) -> Result<(), Error> {
        let mut order = Self::active(&env, order_id)?;
        let mut record = store::fan(&env, order_id, &fan)?;
        if record.parcel != Parcel::Waiting {
            return Err(Error::ParcelNotWaiting);
        }
        if !Self::has_lapsed(&env, &record, env.ledger().timestamp()) {
            return Err(Error::TooEarly);
        }
        Self::settle_lapsed(&env, order_id, &mut order, &fan, &mut record)?;
        save_order(&env, order_id, &order);
        Ok(())
    }

    // ---- Parcels ----

    pub fn submit_tracking(env: Env, order_id: u64, parcels: Vec<Tracking>) -> Result<(), Error> {
        Self::check_batch(parcels.len())?;
        let mut order = Self::active_for_organiser(&env, order_id)?;
        let mut postage = 0;
        let mut late_postage_parcels = 0;
        for parcel in parcels.iter() {
            let mut fan = store::fan(&env, order_id, &parcel.fan)?;
            if fan.parcel != Parcel::Waiting {
                return Err(Error::ParcelNotWaiting);
            }
            if fan.postage_requested_at != 0 && !fan.postage_paid {
                return Err(Error::PostageNotPaid);
            }
            if fan.postage_released {
                order.postage_outstanding -= 1;
            } else if fan.postage_paid {
                // Posted before its postage was released: pay it now.
                fan.postage_released = true;
                postage += fan.postage;
                late_postage_parcels += 1;
            }
            fan.parcel = Parcel::Posted;
            fan.tracking_hash = Some(parcel.hash.clone());
            fan.tracked_at = env.ledger().timestamp();
            order.tracked += 1;
            save_fan(&env, order_id, &parcel.fan, &fan);
            TrackingAdded { order: order_id, fan: parcel.fan, hash: parcel.hash }.publish(&env);
        }
        if postage > 0 {
            order.postage_released += postage;
            let organiser = order.organiser.clone();
            pay(&env, &mut order, &organiser, postage)?;
            PostageReleased { order: order_id, parcels: late_postage_parcels, amount: postage }.publish(&env);
        }
        save_order(&env, order_id, &order);
        Ok(())
    }

    /// Attestor only.
    pub fn mark_delivered(env: Env, order_id: u64, fans: Vec<Address>) -> Result<(), Error> {
        config(&env).attestor.require_auth();
        Self::check_batch(fans.len())?;
        for address in fans.iter() {
            let mut fan = store::fan(&env, order_id, &address)?;
            if fan.parcel != Parcel::Posted && fan.parcel != Parcel::Disputed {
                return Err(Error::ParcelNotPosted);
            }
            if fan.delivered_at != 0 {
                return Err(Error::AlreadyDelivered);
            }
            if fan.parcel == Parcel::Posted && Self::undelivered_too_long(&env, &fan) {
                return Err(Error::TooLate);
            }
            fan.delivered_at = env.ledger().timestamp();
            save_fan(&env, order_id, &address, &fan);
            MarkedDelivered { order: order_id, fan: address }.publish(&env);
        }
        Ok(())
    }

    /// Attestor only. Rejects false tracking of parcels not marked delivered. The
    /// parcel waits for tracking again and the default rules apply to it. After a
    /// default the fan is refunded from the deposit right away instead.
    pub fn reject_tracking(env: Env, order_id: u64, fans: Vec<Address>) -> Result<(), Error> {
        config(&env).attestor.require_auth();
        Self::check_batch(fans.len())?;
        let mut order = Self::shipping(&env, order_id)?;
        for address in fans.iter() {
            let mut fan = store::fan(&env, order_id, &address)?;
            if fan.parcel != Parcel::Posted && fan.parcel != Parcel::Disputed {
                return Err(Error::ParcelNotPosted);
            }
            if fan.delivered_at != 0 {
                return Err(Error::AlreadyDelivered);
            }
            fan.parcel = Parcel::Waiting;
            fan.tracking_hash = None;
            fan.tracked_at = 0;
            fan.disputed_at = 0;
            order.tracked -= 1;
            if fan.postage_released {
                // Released postage without tracking again. New tracking takes it
                // back out, and the postage itself is never paid a second time.
                order.postage_outstanding += 1;
            }
            TrackingRejected { order: order_id, fan: address.clone() }.publish(&env);
            if order.status == Status::Defaulted {
                Self::refund_from_deposit(&env, order_id, &mut order, &address, &mut fan)?;
            } else {
                save_fan(&env, order_id, &address, &fan);
            }
        }
        save_order(&env, order_id, &order);
        Ok(())
    }

    /// The fan confirms the parcel arrived. This also ends an open dispute.
    pub fn confirm_parcel(env: Env, order_id: u64, fan: Address) -> Result<(), Error> {
        fan.require_auth();
        let mut order = Self::shipping(&env, order_id)?;
        let mut record = store::fan(&env, order_id, &fan)?;
        if record.parcel != Parcel::Posted && record.parcel != Parcel::Disputed {
            return Err(Error::ParcelNotPosted);
        }
        Self::complete(&env, order_id, &mut order, &fan, &mut record)?;
        save_order(&env, order_id, &order);
        Ok(())
    }

    /// Anyone. Completes a parcel 7 days after it was marked delivered.
    pub fn complete_parcel(env: Env, order_id: u64, fan: Address) -> Result<(), Error> {
        let mut order = Self::shipping(&env, order_id)?;
        let mut record = store::fan(&env, order_id, &fan)?;
        if record.parcel != Parcel::Posted {
            return Err(Error::ParcelNotPosted);
        }
        if !Self::can_auto_complete(&env, &record) {
            return Err(Error::TooEarly);
        }
        Self::complete(&env, order_id, &mut order, &fan, &mut record)?;
        save_order(&env, order_id, &order);
        Ok(())
    }

    /// Anyone. Refunds a fan from the deposit when the parcel was never marked
    /// delivered in the 90 days after tracking.
    pub fn refund_undelivered(env: Env, order_id: u64, fan: Address) -> Result<(), Error> {
        let mut order = Self::shipping(&env, order_id)?;
        let mut record = store::fan(&env, order_id, &fan)?;
        if record.parcel != Parcel::Posted {
            return Err(Error::ParcelNotPosted);
        }
        if record.delivered_at != 0 {
            return Err(Error::AlreadyDelivered);
        }
        if !Self::undelivered_too_long(&env, &record) {
            return Err(Error::TooEarly);
        }
        Self::refund_from_deposit(&env, order_id, &mut order, &fan, &mut record)?;
        save_order(&env, order_id, &order);
        Ok(())
    }

    // ---- Disputes ----

    pub fn open_dispute(env: Env, order_id: u64, fan: Address) -> Result<(), Error> {
        fan.require_auth();
        Self::shipping(&env, order_id)?;
        let mut record = store::fan(&env, order_id, &fan)?;
        let now = env.ledger().timestamp();
        if record.parcel != Parcel::Posted {
            return Err(Error::ParcelNotPosted);
        }
        if Self::can_auto_complete(&env, &record) || Self::undelivered_too_long(&env, &record) {
            return Err(Error::TooLate);
        }
        if record.delivered_at == 0 && now < record.tracked_at + config(&env).windows.dispute_from {
            return Err(Error::TooEarly);
        }
        record.parcel = Parcel::Disputed;
        record.disputed_at = now;
        save_fan(&env, order_id, &fan, &record);
        DisputeOpened { order: order_id, fan }.publish(&env);
        Ok(())
    }

    /// Resolver only, inside the decision window.
    pub fn resolve_dispute(env: Env, order_id: u64, fan: Address, refund: bool) -> Result<(), Error> {
        let config = config(&env);
        config.resolver.require_auth();
        let record = store::fan(&env, order_id, &fan)?;
        if env.ledger().timestamp() >= record.disputed_at + config.windows.resolve {
            // Also covers parcels that were never disputed.
            return Err(if record.parcel == Parcel::Disputed { Error::TooLate } else { Error::ParcelNotDisputed });
        }
        Self::settle_dispute(&env, order_id, fan, record, refund, false)
    }

    /// Anyone, when the resolver made no decision in time. The organiser wins if
    /// the parcel was marked delivered, otherwise the fan is refunded.
    pub fn timeout_dispute(env: Env, order_id: u64, fan: Address) -> Result<(), Error> {
        let record = store::fan(&env, order_id, &fan)?;
        if env.ledger().timestamp() < record.disputed_at + config(&env).windows.resolve {
            return Err(Error::TooEarly);
        }
        let refund = record.delivered_at == 0;
        Self::settle_dispute(&env, order_id, fan, record, refund, true)
    }

    // ---- Default ----

    /// Anyone. `waiting_fan` is any fan whose parcel is protected and still has
    /// no tracking after the ship-by date plus the grace time.
    pub fn declare_default(env: Env, order_id: u64, waiting_fan: Address) -> Result<(), Error> {
        let mut order = Self::active(&env, order_id)?;
        let now = env.ledger().timestamp();
        if now < order.terms.ship_by + config(&env).windows.default_grace {
            return Err(Error::TooEarly);
        }
        let fan = store::fan(&env, order_id, &waiting_fan)?;
        if fan.parcel != Parcel::Waiting || Self::has_lapsed(&env, &fan, now) {
            return Err(Error::NotProtected);
        }
        order.status = Status::Defaulted;
        order.defaulted_at = now;
        order.default_scanning = true;
        order.cursor = 0;
        let mut record = record(&env, &order.organiser);
        record.defaulted = true;
        write(&env, &DataKey::Record(order.organiser.clone()), &record);
        save_order(&env, order_id, &order);
        DefaultDeclared { order: order_id, organiser: order.organiser }.publish(&env);
        Ok(())
    }

    /// Anyone. Works through the fan list twice, `limit` fans per call. The first
    /// pass settles parcels that had lost protection, so they do not dilute the
    /// others. The second pass pays every protected fan without tracking.
    /// Returns true when finished.
    pub fn default_batch(env: Env, order_id: u64, limit: u32) -> Result<bool, Error> {
        Self::check_batch(limit)?;
        let mut order = order(&env, order_id)?;
        if order.status != Status::Defaulted {
            return Err(Error::WrongStatus);
        }
        let list = fans(&env, order_id);
        if !order.default_scanning && order.cursor == list.len() {
            return Err(Error::NothingToPay);
        }
        let end = list.len().min(order.cursor + limit);
        while order.cursor < end {
            let address = list.get_unchecked(order.cursor);
            order.cursor += 1;
            let mut fan = store::fan(&env, order_id, &address)?;
            if fan.parcel != Parcel::Waiting {
                continue;
            }
            if order.default_scanning {
                if Self::has_lapsed(&env, &fan, order.defaulted_at) {
                    Self::settle_lapsed(&env, order_id, &mut order, &address, &mut fan)?;
                }
            } else {
                Self::refund_from_deposit(&env, order_id, &mut order, &address, &mut fan)?;
            }
        }
        let mut done = false;
        if order.cursor == list.len() {
            if order.default_scanning {
                order.default_scanning = false;
                order.cursor = 0;
            } else {
                done = true;
            }
        }
        save_order(&env, order_id, &order);
        Ok(done)
    }

    // ---- Extension and cancellation ----

    pub fn propose_extension(env: Env, order_id: u64, new_ship_by: u64) -> Result<(), Error> {
        let mut order = Self::active_for_organiser(&env, order_id)?;
        if order.extension.new_ship_by != 0 {
            return Err(Error::ExtensionUsed);
        }
        if new_ship_by <= order.terms.ship_by
            || new_ship_by > order.terms.ship_by + config(&env).windows.max_extension
        {
            return Err(Error::BadTerms);
        }
        order.extension.new_ship_by = new_ship_by;
        save_order(&env, order_id, &order);
        ExtensionProposed { order: order_id, new_ship_by }.publish(&env);
        Ok(())
    }

    /// A fan approves the proposed extension. It takes effect once fans holding
    /// more than half of all units have approved.
    pub fn approve_extension(env: Env, order_id: u64, fan: Address) -> Result<bool, Error> {
        fan.require_auth();
        let mut order = Self::active(&env, order_id)?;
        if order.extension.new_ship_by == 0 || order.extension.granted {
            return Err(Error::NoExtension);
        }
        let mut record = store::fan(&env, order_id, &fan)?;
        if record.approved_extension {
            return Err(Error::AlreadyApproved);
        }
        record.approved_extension = true;
        save_fan(&env, order_id, &fan, &record);
        order.extension.approved_units += record.units;
        ExtensionApproved { order: order_id, fan, units: record.units }.publish(&env);
        if order.extension.approved_units as u64 * 2 > order.units as u64 {
            order.extension.granted = true;
            order.terms.ship_by = order.extension.new_ship_by;
            ExtensionGranted { order: order_id, new_ship_by: order.terms.ship_by }.publish(&env);
        }
        save_order(&env, order_id, &order);
        Ok(order.extension.granted)
    }

    /// The organiser cancels after release and before any parcel is posted, by
    /// giving back all purchase money and any postage already released.
    /// Fans are then refunded in full with `refund_batch`.
    pub fn cancel_order(env: Env, order_id: u64) -> Result<i128, Error> {
        let mut order = Self::active_for_organiser(&env, order_id)?;
        if order.tracked > 0 {
            return Err(Error::AlreadyPosting);
        }
        let amount = order.purchase - order.shipping_returned + order.postage_released;
        let organiser = order.organiser.clone();
        take(&env, &mut order, &organiser, amount);
        order.status = Status::Refunding;
        order.refund_reason = RefundReason::Cancelled;
        order.cursor = 0;
        save_order(&env, order_id, &order);
        OrderCancelled { order: order_id, returned: amount }.publish(&env);
        RefundsStarted { order: order_id, reason: RefundReason::Cancelled }.publish(&env);
        Ok(amount)
    }

    // ---- Close ----

    /// Anyone, once every parcel is settled. Backers are paid first, then the
    /// organiser.
    pub fn close_order(env: Env, order_id: u64) -> Result<(), Error> {
        let mut order = Self::shipping(&env, order_id)?;
        if order.unsettled > 0 {
            return Err(Error::NotSettled);
        }
        let mut list = backers(&env, order_id);
        let deposit = order.deposit_left.min(order.backer_deposit);
        let rewards = order.backer_rewards;
        let (mut deposit_paid, mut rewards_paid) = (0, 0);
        for (i, mut backer) in list.clone().iter().enumerate() {
            // The last backer gets what rounding left over.
            let last = i as u32 + 1 == list.len();
            let deposit_part =
                if last { deposit - deposit_paid } else { deposit * backer.amount / order.backer_deposit };
            let reward_part =
                if last { rewards - rewards_paid } else { rewards * backer.amount / order.backer_deposit };
            deposit_paid += deposit_part;
            rewards_paid += reward_part;
            pay(&env, &mut order, &backer.address, deposit_part + reward_part)?;
            backer.paid = deposit_part + reward_part;
            list.set(i as u32, backer);
        }
        write(&env, &DataKey::Backers(order_id), &list);
        order.deposit_left = 0;
        order.backer_rewards = 0;
        let to_organiser = Self::pay_rest_to_organiser(&env, &mut order)?;

        // Small orders and orders where most of the value failed build no record.
        let counted = order.status == Status::Active
            && order.completed_parcels >= RECORD_MIN_PARCELS
            && order.completed_purchase >= RECORD_MIN_PURCHASE
            && order.completed_purchase * 2 > order.purchase;
        if counted {
            let mut record = record(&env, &order.organiser);
            record.completed_orders += 1;
            record.largest_completed = record.largest_completed.max(order.completed_purchase);
            write(&env, &DataKey::Record(order.organiser.clone()), &record);
        }
        order.status = Status::Closed;
        change_open_purchase(&env, &order.organiser, -order.purchase);
        save_order(&env, order_id, &order);
        OrderClosed { order: order_id, to_backers: deposit_paid + rewards_paid, to_organiser, counted }
            .publish(&env);
        Ok(())
    }

    /// Anyone. Sends a payment that the token refused earlier to its owner.
    pub fn claim_credit(env: Env, token: Address, to: Address) -> Result<i128, Error> {
        let key = DataKey::Credit(token.clone(), to.clone());
        let amount: i128 = read(&env, &key).ok_or(Error::NothingToPay)?;
        env.storage().persistent().remove(&key);
        TokenClient::new(&env, &token).transfer(&env.current_contract_address(), &to, &amount);
        CreditClaimed { token, to, amount }.publish(&env);
        Ok(amount)
    }

    // ---- Reads ----

    /// Live guaranteed refund for fans still waiting, in hundredths of a percent
    /// of purchase money (10000 = 100%). Zero when nobody is waiting.
    pub fn guaranteed_refund_bps(env: Env, order_id: u64) -> Result<u32, Error> {
        let order = order(&env, order_id)?;
        Ok(match order.status {
            // The contract still holds, or again holds, all purchase money.
            Status::Open | Status::Refunding if order.units > 0 => BPS as u32,
            Status::Active | Status::Defaulted if order.unsettled > 0 => {
                (order.deposit_left * BPS / order.waiting_purchase.max(1)).min(BPS) as u32
            }
            _ => 0,
        })
    }

    pub fn quote(env: Env, order_id: u64, quantities: Vec<u32>) -> Result<Quote, Error> {
        Self::price(&order(&env, order_id)?, &quantities)
    }

    /// Deposit the order needs at its current size.
    pub fn deposit_needed_now(env: Env, order_id: u64) -> Result<i128, Error> {
        Ok(Self::deposit_needed(&order(&env, order_id)?))
    }

    pub fn get_order(env: Env, order_id: u64) -> Result<Order, Error> {
        order(&env, order_id)
    }

    pub fn get_fan(env: Env, order_id: u64, fan: Address) -> Result<Fan, Error> {
        store::fan(&env, order_id, &fan)
    }

    pub fn get_fans(env: Env, order_id: u64) -> Vec<Address> {
        fans(&env, order_id)
    }

    pub fn get_backers(env: Env, order_id: u64) -> Vec<Backer> {
        backers(&env, order_id)
    }

    pub fn organiser_record(env: Env, organiser: Address) -> Record {
        record(&env, &organiser)
    }

    /// Most purchase money the organiser's running orders may hold together.
    pub fn organiser_cap(env: Env, organiser: Address) -> i128 {
        Self::cap_for(&record(&env, &organiser))
    }

    /// Purchase money of all the organiser's orders not Closed or Refunded.
    pub fn organiser_open_purchase(env: Env, organiser: Address) -> i128 {
        open_purchase(&env, &organiser)
    }

    pub fn id_flag(env: Env, organiser: Address) -> u64 {
        read(&env, &DataKey::IdFlag(organiser)).unwrap_or(0)
    }

    pub fn credit_of(env: Env, token: Address, owner: Address) -> i128 {
        read(&env, &DataKey::Credit(token, owner)).unwrap_or(0)
    }

    /// Number of the newest order. The first number is set at deployment.
    pub fn last_order(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::LastOrder).unwrap_or(0)
    }

    pub fn get_config(env: Env) -> Config {
        config(&env)
    }
}

impl FanOrders {
    fn check_batch(size: u32) -> Result<(), Error> {
        if size == 0 || size > MAX_BATCH {
            return Err(Error::BadBatch);
        }
        Ok(())
    }

    fn active(env: &Env, order_id: u64) -> Result<Order, Error> {
        let order = order(env, order_id)?;
        if order.status != Status::Active {
            return Err(Error::WrongStatus);
        }
        Ok(order)
    }

    fn active_for_organiser(env: &Env, order_id: u64) -> Result<Order, Error> {
        let order = Self::active(env, order_id)?;
        order.organiser.require_auth();
        Ok(order)
    }

    /// Posted parcels carry on after a default, once its first pass is done.
    fn shipping(env: &Env, order_id: u64) -> Result<Order, Error> {
        let order = order(env, order_id)?;
        match order.status {
            Status::Active => Ok(order),
            Status::Defaulted if order.default_scanning => Err(Error::DefaultInProgress),
            Status::Defaulted => Ok(order),
            _ => Err(Error::WrongStatus),
        }
    }

    fn cap_for(record: &Record) -> i128 {
        (record.largest_completed * 2).clamp(MIN_CAP, MAX_CAP)
    }

    fn price(order: &Order, quantities: &Vec<u32>) -> Result<Quote, Error> {
        if quantities.len() != order.terms.items.len() {
            return Err(Error::BadQuantity);
        }
        let mut quote = Quote { purchase: 0, shipping: 0, organiser_fee: 0, app_fee: 0, total: 0, units: 0 };
        for (quantity, item) in quantities.iter().zip(order.terms.items.iter()) {
            if quantity > item.max_quantity {
                return Err(Error::BadQuantity);
            }
            quote.units += quantity;
            quote.shipping += item.group_shipping * quantity as i128;
            quote.purchase += (item.price + item.group_shipping) * quantity as i128;
        }
        if quote.units == 0 {
            return Err(Error::BadQuantity);
        }
        quote.organiser_fee = order.terms.fee_per_unit * quote.units as i128;
        quote.app_fee = quote.purchase * APP_FEE_BPS / BPS;
        quote.total = quote.purchase + quote.organiser_fee + quote.app_fee;
        Ok(quote)
    }

    /// Rounded up, so the deposit is never below the promised percentage.
    fn deposit_needed(order: &Order) -> i128 {
        (order.purchase * order.deposit_bps as i128 + BPS - 1) / BPS
    }

    fn add_backer(env: &Env, order_id: u64, from: &Address, amount: i128) -> Result<(), Error> {
        let mut list = backers(env, order_id);
        match list.iter().position(|b| b.address == *from) {
            Some(i) => {
                let mut backer = list.get_unchecked(i as u32);
                backer.amount += amount;
                list.set(i as u32, backer);
            }
            None => {
                if list.len() >= MAX_BACKERS {
                    return Err(Error::TooManyBackers);
                }
                list.push_back(Backer { address: from.clone(), amount, paid: 0 });
            }
        }
        write(env, &DataKey::Backers(order_id), &list);
        Ok(())
    }

    fn shipping_part(order: &Order, fan: &Fan) -> i128 {
        if order.shipping == 0 {
            0
        } else {
            order.shipping_returned * fan.shipping / order.shipping
        }
    }

    /// Purchase money minus the group shipping the fan got or will get back.
    fn net_purchase(order: &Order, fan: &Fan) -> i128 {
        fan.purchase - Self::shipping_part(order, fan)
    }

    /// Marks the fan's returned group shipping as paid and returns the amount.
    fn collect_shipping(order: &Order, fan: &mut Fan) -> i128 {
        let part = Self::shipping_part(order, fan);
        let owed = part - fan.shipping_received;
        fan.shipping_received = part;
        owed
    }

    /// Unlocks both fees of a fan and returns their sum.
    fn collect_fees(fan: &mut Fan) -> i128 {
        let fees = fan.organiser_fee + fan.app_fee;
        fan.organiser_fee = 0;
        fan.app_fee = 0;
        fees
    }

    fn has_lapsed(env: &Env, fan: &Fan, at: u64) -> bool {
        fan.postage_requested_at != 0
            && !fan.postage_paid
            && at >= fan.postage_requested_at + config(env).windows.pay_postage
    }

    fn can_auto_complete(env: &Env, fan: &Fan) -> bool {
        fan.delivered_at != 0
            && env.ledger().timestamp() >= fan.delivered_at + config(env).windows.delivered_complete
    }

    fn undelivered_too_long(env: &Env, fan: &Fan) -> bool {
        fan.delivered_at == 0
            && env.ledger().timestamp() >= fan.tracked_at + config(env).windows.undelivered_refund
    }

    /// Takes a settled parcel out of the group that shares the deposit.
    fn settle(order: &mut Order, fan: &Fan) {
        order.waiting_purchase = (order.waiting_purchase - Self::net_purchase(order, fan)).max(0);
        order.unsettled -= 1;
        order.settled += 1;
    }

    fn settle_lapsed(
        env: &Env,
        order_id: u64,
        order: &mut Order,
        address: &Address,
        fan: &mut Fan,
    ) -> Result<(), Error> {
        let fees = Self::collect_fees(fan);
        let amount = fees + Self::collect_shipping(order, fan);
        fan.parcel = Parcel::Lapsed;
        fan.refunded += fees;
        Self::settle(order, fan);
        pay(env, order, address, amount)?;
        save_fan(env, order_id, address, fan);
        ParcelLapsed { order: order_id, fan: address.clone(), fees_refunded: fees }.publish(env);
        Ok(())
    }

    fn complete(
        env: &Env,
        order_id: u64,
        order: &mut Order,
        address: &Address,
        fan: &mut Fan,
    ) -> Result<(), Error> {
        let (organiser_fee, app_fee) = (fan.organiser_fee, fan.app_fee);
        Self::collect_fees(fan);
        let shipping = Self::collect_shipping(order, fan);
        fan.parcel = Parcel::Completed;
        Self::settle(order, fan);
        order.completed_purchase += fan.purchase;
        order.completed_parcels += 1;
        let reward =
            organiser_fee * BACKER_FEE_BPS * order.backer_deposit / (BPS * order.deposit_required);
        order.backer_rewards += reward;
        let organiser = order.organiser.clone();
        pay(env, order, &organiser, organiser_fee - reward)?;
        pay(env, order, &config(env).app_wallet, app_fee)?;
        pay(env, order, address, shipping)?;
        save_fan(env, order_id, address, fan);
        ParcelCompleted { order: order_id, fan: address.clone(), organiser_fee, app_fee }.publish(env);
        Ok(())
    }

    /// Pays a fan the locked fees, unreleased postage and a share of the deposit.
    /// The share is proportional among everyone still waiting, so parcels in the
    /// post or in dispute keep theirs, and it never exceeds the purchase money.
    fn refund_from_deposit(
        env: &Env,
        order_id: u64,
        order: &mut Order,
        address: &Address,
        fan: &mut Fan,
    ) -> Result<(), Error> {
        let net = Self::net_purchase(order, fan);
        let group = order.waiting_purchase.max(net).max(1);
        let share = net.min(order.deposit_left * net / group);
        order.deposit_left -= share;
        let mut amount = share + Self::collect_fees(fan) + Self::collect_shipping(order, fan);
        if fan.postage_paid && !fan.postage_released {
            amount += fan.postage;
        }
        fan.parcel = Parcel::Refunded;
        fan.refunded += amount;
        Self::settle(order, fan);
        pay(env, order, address, amount)?;
        save_fan(env, order_id, address, fan);
        FanRefunded { order: order_id, fan: address.clone(), amount }.publish(env);
        Ok(())
    }

    fn settle_dispute(
        env: &Env,
        order_id: u64,
        address: Address,
        mut fan: Fan,
        refund: bool,
        by_timeout: bool,
    ) -> Result<(), Error> {
        let mut order = Self::shipping(env, order_id)?;
        if fan.parcel != Parcel::Disputed {
            return Err(Error::ParcelNotDisputed);
        }
        if refund {
            Self::refund_from_deposit(env, order_id, &mut order, &address, &mut fan)?;
        } else {
            Self::complete(env, order_id, &mut order, &address, &mut fan)?;
        }
        save_order(env, order_id, &order);
        DisputeSettled { order: order_id, fan: address, refunded: refund, by_timeout }.publish(env);
        Ok(())
    }

    /// Everything the order still holds once all fans and backers are paid is
    /// the organiser's own deposit, plus rounding of a few ten-millionths.
    fn pay_rest_to_organiser(env: &Env, order: &mut Order) -> Result<i128, Error> {
        let rest = order.money_in - order.money_out;
        let organiser = order.organiser.clone();
        pay(env, order, &organiser, rest)?;
        Ok(rest)
    }
}
