use soroban_sdk::{contracterror, contracttype, Address, BytesN, Vec};

/// Time windows in seconds. They are fixed when the contract is deployed.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Windows {
    /// Shortest time an order can give for locking the deposit after the join deadline.
    pub lock_deposit: u64,
    /// Time a fan has to pay home postage after it is requested.
    pub pay_postage: u64,
    /// Time after "marked delivered" when a parcel completes by itself.
    pub delivered_complete: u64,
    /// Time after tracking when an undelivered parcel can be disputed.
    pub dispute_from: u64,
    /// Time after tracking when a parcel never marked delivered is refunded.
    pub undelivered_refund: u64,
    /// Time the resolver has to decide a dispute.
    pub resolve: u64,
    /// Time after the ship-by date before a default can be declared.
    pub default_grace: u64,
    /// Longest extension of the ship-by date.
    pub max_extension: u64,
}

const DAY: u64 = 86_400;

impl Windows {
    pub fn standard() -> Self {
        Windows {
            lock_deposit: 3 * DAY,
            pay_postage: 21 * DAY,
            delivered_complete: 7 * DAY,
            dispute_from: 45 * DAY,
            undelivered_refund: 90 * DAY,
            resolve: 14 * DAY,
            default_grace: 7 * DAY,
            max_extension: 30 * DAY,
        }
    }
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    /// Marks organiser ID flags and deliveries.
    pub attestor: Address,
    /// Decides disputes.
    pub resolver: Address,
    /// Receives the app fee of completed parcels.
    pub app_wallet: Address,
    /// Tokens an order may use. All have 7 decimals.
    pub tokens: Vec<Address>,
    pub windows: Windows,
    /// True when the windows differ from the standard ones (demo deployment).
    pub demo_windows: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Item {
    pub price: i128,
    pub group_shipping: i128,
    pub max_quantity: u32,
}

/// What the organiser sets when opening an order. Never changes afterwards,
/// apart from the ship-by date through an approved extension.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    pub token: Address,
    pub items: Vec<Item>,
    pub min_units: u32,
    pub join_deadline: u64,
    /// Time to lock the deposit after the join deadline, in seconds.
    pub lock_deposit: u64,
    pub ship_by: u64,
    pub fee_per_unit: i128,
    pub max_postage: i128,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    /// Fans can join, or the organiser is locking the deposit.
    Open = 0,
    /// Deposit locked, purchase money released.
    Active = 1,
    /// Full refunds are being paid in batches.
    Refunding = 2,
    Refunded = 3,
    /// Organiser defaulted. Fans are being paid from the deposit.
    Defaulted = 4,
    Closed = 5,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum RefundReason {
    None = 0,
    MinimumMissed = 1,
    DepositMissed = 2,
    Cancelled = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Extension {
    /// Zero until the organiser proposes the one allowed extension.
    pub new_ship_by: u64,
    pub approved_units: u32,
    pub granted: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub organiser: Address,
    pub terms: Terms,
    pub status: Status,
    pub deposit_bps: u32,
    /// Units sold per item.
    pub sold: Vec<u32>,
    pub units: u32,
    pub purchase: i128,
    pub shipping: i128,
    pub shipping_returned: i128,
    pub deposit_required: i128,
    pub organiser_deposit: i128,
    pub backer_deposit: i128,
    pub deposit_left: i128,
    /// Purchase money of fans whose parcels are not settled yet.
    pub waiting_purchase: i128,
    pub unsettled: u32,
    pub settled: u32,
    /// Parcels with tracking, settled ones included. Rejected tracking is taken out.
    pub tracked: u32,
    /// Parcels with released postage and no tracking yet.
    pub postage_outstanding: u32,
    pub postage_released: i128,
    /// Backers' part of the organiser fee, held until close.
    pub backer_rewards: i128,
    pub completed_purchase: i128,
    pub completed_parcels: u32,
    pub money_in: i128,
    pub money_out: i128,
    /// Position in the fan list for batched payouts.
    pub cursor: u32,
    pub refund_reason: RefundReason,
    pub defaulted_at: u64,
    /// True while a default is still removing parcels that lost protection.
    pub default_scanning: bool,
    pub receipt_hash: Option<BytesN<32>>,
    pub box_photo_hash: Option<BytesN<32>>,
    /// Set by the attestor. Home postage can only be requested afterwards.
    pub box_confirmed: bool,
    pub extension: Extension,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Parcel {
    Waiting = 0,
    Posted = 1,
    Disputed = 2,
    Completed = 3,
    Refunded = 4,
    /// Home postage was not paid in time, so the parcel lost protection.
    Lapsed = 5,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Fan {
    pub quantities: Vec<u32>,
    pub units: u32,
    pub purchase: i128,
    pub shipping: i128,
    /// Fees still locked for this fan. Zero once released or refunded.
    pub organiser_fee: i128,
    pub app_fee: i128,
    pub shipping_received: i128,
    pub postage: i128,
    /// Zero until postage is requested.
    pub postage_requested_at: u64,
    pub postage_paid: bool,
    pub postage_released: bool,
    pub parcel: Parcel,
    pub tracking_hash: Option<BytesN<32>>,
    pub tracked_at: u64,
    pub delivered_at: u64,
    pub disputed_at: u64,
    pub approved_extension: bool,
    /// Total refunded to this fan.
    pub refunded: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Backer {
    pub address: Address,
    pub amount: i128,
    /// What came back when the order ended, with earnings. Zero until then.
    pub paid: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Record {
    pub completed_orders: u32,
    pub largest_completed: i128,
    pub defaulted: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Quote {
    pub purchase: i128,
    pub shipping: i128,
    pub organiser_fee: i128,
    pub app_fee: i128,
    pub total: i128,
    pub units: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PostageRequest {
    pub fan: Address,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Tracking {
    pub fan: Address,
    pub hash: BytesN<32>,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Config,
    LastOrder,
    Order(u64),
    Fans(u64),
    Fan(u64, Address),
    Backers(u64),
    Record(Address),
    /// Purchase money of an organiser's orders that are not Closed or Refunded.
    OpenPurchase(Address),
    IdFlag(Address),
    Credit(Address, Address),
}

#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadConfig = 1,
    BadTerms = 2,
    TokenNotAllowed = 3,
    FeeTooHigh = 4,
    NoValidId = 5,
    OrganiserDefaulted = 6,
    OrderNotFound = 7,
    FanNotFound = 8,
    WrongStatus = 9,
    JoiningClosed = 10,
    AlreadyJoined = 11,
    BadQuantity = 12,
    OverCap = 13,
    OrderFull = 14,
    TooEarly = 15,
    TooLate = 16,
    MinimumNotMet = 17,
    BadAmount = 18,
    BackersOverLimit = 19,
    TooManyBackers = 20,
    BadBatch = 21,
    ParcelNotWaiting = 22,
    ParcelNotPosted = 23,
    ParcelNotDisputed = 24,
    PostageAlreadyRequested = 25,
    PostageNotDue = 26,
    PostageNotPaid = 27,
    PostageBatchLocked = 28,
    AlreadyDelivered = 29,
    AlreadyPosting = 30,
    NotProtected = 31,
    ExtensionUsed = 32,
    NoExtension = 33,
    AlreadyApproved = 34,
    NotSettled = 35,
    NothingToPay = 36,
    DefaultInProgress = 37,
    NotEnoughHeld = 38,
    OrganiserCannotJoin = 39,
    NoBoxPhoto = 40,
    BoxNotConfirmed = 41,
}
