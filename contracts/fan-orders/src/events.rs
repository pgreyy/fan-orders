use crate::types::RefundReason;
use soroban_sdk::{contractevent, Address, BytesN};

#[contractevent]
pub struct IdFlagSet { #[topic] pub organiser: Address, pub valid_until: u64 }
#[contractevent]
pub struct OrderOpened { #[topic] pub order: u64, #[topic] pub organiser: Address, pub cap: i128, pub deposit_bps: u32 }
#[contractevent]
pub struct Joined { #[topic] pub order: u64, #[topic] pub fan: Address, pub units: u32, pub paid: i128 }
#[contractevent]
pub struct Left { #[topic] pub order: u64, #[topic] pub fan: Address, pub refunded: i128 }
#[contractevent]
pub struct RefundsStarted { #[topic] pub order: u64, pub reason: RefundReason }
#[contractevent]
pub struct FanRefunded { #[topic] pub order: u64, #[topic] pub fan: Address, pub amount: i128 }
#[contractevent]
pub struct RefundsFinished { #[topic] pub order: u64 }
#[contractevent]
pub struct DepositFunded { #[topic] pub order: u64, #[topic] pub from: Address, pub amount: i128 }
#[contractevent]
pub struct PurchaseReleased { #[topic] pub order: u64, pub deposit: i128, pub purchase: i128 }
#[contractevent]
pub struct ReceiptRecorded { #[topic] pub order: u64, pub hash: BytesN<32> }
#[contractevent]
pub struct BoxPhotoRecorded { #[topic] pub order: u64, pub hash: BytesN<32> }
#[contractevent]
pub struct BoxConfirmed { #[topic] pub order: u64, pub hash: BytesN<32> }
#[contractevent]
pub struct TrackingRejected { #[topic] pub order: u64, #[topic] pub fan: Address }
#[contractevent]
pub struct ShippingReturned { #[topic] pub order: u64, pub amount: i128 }
#[contractevent]
pub struct ShippingPaid { #[topic] pub order: u64, #[topic] pub fan: Address, pub amount: i128 }
#[contractevent]
pub struct PostageRequested { #[topic] pub order: u64, #[topic] pub fan: Address, pub amount: i128 }
#[contractevent]
pub struct PostagePaid { #[topic] pub order: u64, #[topic] pub fan: Address, pub amount: i128 }
#[contractevent]
pub struct PostageReleased { #[topic] pub order: u64, pub parcels: u32, pub amount: i128 }
#[contractevent]
pub struct ParcelLapsed { #[topic] pub order: u64, #[topic] pub fan: Address, pub fees_refunded: i128 }
#[contractevent]
pub struct TrackingAdded { #[topic] pub order: u64, #[topic] pub fan: Address, pub hash: BytesN<32> }
#[contractevent]
pub struct MarkedDelivered { #[topic] pub order: u64, #[topic] pub fan: Address }
#[contractevent]
pub struct ParcelCompleted { #[topic] pub order: u64, #[topic] pub fan: Address, pub organiser_fee: i128, pub app_fee: i128 }
#[contractevent]
pub struct DisputeOpened { #[topic] pub order: u64, #[topic] pub fan: Address }
#[contractevent]
pub struct DisputeSettled { #[topic] pub order: u64, #[topic] pub fan: Address, pub refunded: bool, pub by_timeout: bool }
#[contractevent]
pub struct DefaultDeclared { #[topic] pub order: u64, #[topic] pub organiser: Address }
#[contractevent]
pub struct ExtensionProposed { #[topic] pub order: u64, pub new_ship_by: u64 }
#[contractevent]
pub struct ExtensionApproved { #[topic] pub order: u64, #[topic] pub fan: Address, pub units: u32 }
#[contractevent]
pub struct ExtensionGranted { #[topic] pub order: u64, pub new_ship_by: u64 }
#[contractevent]
pub struct OrderCancelled { #[topic] pub order: u64, pub returned: i128 }
#[contractevent]
pub struct OrderClosed { #[topic] pub order: u64, pub to_backers: i128, pub to_organiser: i128, pub counted: bool }
#[contractevent]
pub struct CreditStored { #[topic] pub token: Address, #[topic] pub to: Address, pub amount: i128 }
#[contractevent]
pub struct CreditClaimed { #[topic] pub token: Address, #[topic] pub to: Address, pub amount: i128 }
