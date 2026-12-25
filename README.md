# fan-orders

Group orders for fans, with a deposit from the organiser. A smart contract on Stellar testnet, a TypeScript client and a demo. There is no website yet.

A fan organiser collects money from fans in many countries, buys K-pop merch or sealed Japanese card boxes from any shop, and posts them out. The shop never joins the app. The organiser has to lock a deposit before touching the fans' money. If they disappear, fans are paid from that deposit, so every order has a minimum refund that anyone can look up.

**Testnet only. Unaudited. Do not use it with real money.**

## How an order runs

"Purchase money" means item prices plus group shipping.

1. The organiser opens an order with up to 8 items, a minimum number of units, a join deadline and a ship-by date.
2. Fans join and pay purchase money and fees into the contract. Until the join deadline they can leave with a full refund.
3. If the minimum is missed at the deadline, anyone can trigger full refunds.
4. If the minimum is met, the organiser has 3 days to lock the deposit. Backers may fund up to half of it. If it is not locked in time, anyone can trigger full refunds.
5. Once the deposit is complete, the purchase money goes to the organiser. All fees stay locked.
6. The organiser asks each fan for home postage, posts the parcels and submits a tracking hash for each one.
7. A parcel completes when the fan confirms it, 7 days after it is marked delivered, or 90 days after tracking with no dispute. That fan's fees are then released.
8. When every parcel is settled, anyone can close the order. The remaining deposit goes back to its owners.

## The rules

**Deposit.** 80% of purchase money. It drops to 70% after 3 completed orders and 60% after 10.

**Order cap.** 500 USDC of purchase money until an order is completed, then twice the organiser's largest completed order. An order counts as completed when parcels worth more than half of its purchase money completed.

**Organiser ID.** An organiser needs a valid ID flag to open an order. The contract stores the flag's expiry time and no personal data.

**Guaranteed refund.** `guaranteed_refund_bps` returns the live share of purchase money that waiting fans would get back. With an 80% deposit it starts at 80% and rises as parcels complete.

**Unused group shipping.** The organiser can return it before the first parcel is posted or settled. Fans share it by what they paid for shipping.

**Home postage.** Paid postage is released for up to 10 parcels at a time. The next batch unlocks when the previous one has tracking. A fan who has not paid 21 days after the request loses protection on that parcel and gets the locked fees back.

**Disputes.** A fan can dispute a parcel that is marked delivered until it completes, or from 45 days after tracking if it is not. Only that fan's share is frozen. The resolver has 14 days to decide. Without a decision, the organiser wins if the parcel was marked delivered, otherwise the fan is refunded. A refund is the fan's locked fees plus deposit money. The deposit part is limited to the fan's proportional share of what is left, and to the purchase money they paid.

**Default.** If protected parcels still have no tracking 7 days after the ship-by date, anyone can declare a default. Those fans get back their locked fees, unreleased postage and a proportional share of the deposit, never more than the purchase money they paid. Parcels in the post or in dispute keep their share reserved. The organiser's part of the deposit is used first, then the backers' part. The organiser can never open another order.

**Extension.** The ship-by date can move once, by up to 30 days, if fans holding more than half the units approve.

**Cancelling.** After release and before the first parcel is posted, the organiser can cancel by returning all purchase money and any postage already released. Fans are refunded in full and the deposit goes back.

**Proof hashes.** The organiser can record hashes of the receipt and the box photo. They never release money.

## Fees

| Fee | Amount | When it is paid out |
|---|---|---|
| Organiser fee | Set per unit, at most 15% of purchase money | When that fan's parcel completes |
| App fee | 2% of purchase money | When that fan's parcel completes |
| Backer earnings | 40% of the organiser fee x the share of the deposit they funded | When the order closes |

Backer earnings come out of the organiser fee. Fans do not pay extra for them.

## Run it

You need Rust, Node.js 22.12 or newer and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30 or newer.

```bash
npm run demo
```

This builds the contracts, deploys them to testnet with a mock USDC and runs four orders. It creates new test accounts each time and keeps their keys in memory only. The contract IDs and transaction links are written to [DEPLOYMENTS.md](DEPLOYMENTS.md).

The demo contract uses windows of seconds and minutes instead of days. They are set at deployment and cannot be changed later. `get_config` shows them and sets `demo_windows` to true.

The contract tests run with `cargo test`.

## What is in the repo

| Path | Contents |
|---|---|
| [contracts/fan-orders](contracts/fan-orders) | The order contract |
| [contracts/mock-usdc](contracts/mock-usdc) | Mock USDC for the demo, built on the OpenZeppelin fungible token |
| [client/src](client/src) | TypeScript client covering every contract function, using Stellar RPC |
| [demo](demo) | The four demo orders |

## Who controls the money

The contract has no upgrade function and no function that lets an admin withdraw funds. The attestor, resolver, app wallet, accepted tokens and time windows are fixed at deployment. Each order keeps its own count of money in and money out, and a payout can never exceed what that order still holds.

If the token refuses a payment to one account, the amount is kept as a credit that `claim_credit` sends later. One broken account cannot block refunds for the others.

## Limits

- The attestor and the resolver are trusted keys. A dishonest attestor could approve fake IDs or mark parcels delivered that are not. A dishonest resolver could decide disputes wrongly. The keys cannot be replaced after deployment.
- The contract is unaudited and runs on testnet only.
- An organiser could build a fake record with their own buyer accounts, which raises their cap and lowers their deposit.
- An organiser can have several orders open at once. The cap applies to each order, not to the total.
- The contract cannot check that a tracking hash belongs to a real parcel. A false one delays the refund until the fan can open a dispute.
- The guaranteed refund can be below 100%. If nothing is posted, an 80% deposit returns 80% of purchase money plus the locked fees.
- An order holds at most 200 fans and 10 backers. Each fan joins once and gets one parcel.

## What makes this different

The shop never joins the app, so fans can order from any shop. The organiser must lock a deposit before receiving the money, and every order shows the minimum refund fans get if the organiser disappears. Backers can help an organiser fund the deposit, and home postage has a maximum shown before anyone joins.
