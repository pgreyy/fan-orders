# fan-orders

Group orders for fans, with a deposit from the organiser. A smart contract on Stellar testnet, a TypeScript client and a demo. There is no website yet.

A fan organiser collects money from fans in many countries, buys K-pop merch or sealed Japanese card boxes from any shop, and posts them out. The shop never joins the app. The organiser has to lock a deposit before touching the fans' money. If they disappear, fans are paid from that deposit, so every order has a minimum refund that anyone can look up.

**Testnet only. Unaudited. Do not use it with real money.**

## How an order runs

"Purchase money" means item prices plus group shipping.

1. The organiser opens an order with up to 8 items, a minimum number of units, a join deadline and a ship-by date. The join deadline is at most 60 days after opening, and the ship-by date at most 180 days after the join deadline.
2. Fans join and pay purchase money and fees into the contract. Until the join deadline they can leave with a full refund.
3. If the minimum is missed at the deadline, anyone can trigger full refunds.
4. If the minimum is met, the organiser has 3 days to lock the deposit. Backers may fund up to half of it. If it is not locked in time, anyone can trigger full refunds.
5. Once the deposit is complete, the purchase money goes to the organiser. All fees stay locked.
6. When the box arrives, the organiser records a hash of the box photo and the attestor confirms the box. Only then can the organiser ask fans for home postage.
7. The organiser posts the parcels and submits a tracking hash for each one.
8. A parcel completes when the fan confirms it, or 7 days after it is marked delivered. That fan's fees are then released.
9. When every parcel is settled, anyone can close the order. The remaining deposit goes back to its owners.

## The rules

**Deposit.** 80% of purchase money. It drops to 70% after 10 completed orders and 60% after 20, and never goes lower.

**Order cap.** The cap is twice the organiser's largest completed order, never below 500 USDC and never above 5,000 USDC. It covers the purchase money of all the organiser's orders together, except orders that are closed or refunded.

**No minimum order size.** Organisers can open orders of any total up to their cap. Small orders work the same way and have the same protection.

**Building a record.** An order counts towards the organiser's record, which sets the cap and the deposit percentage, when all of these are true:

- at least 5 parcels completed
- at least 50 USDC of purchase money completed
- more than half of the order's purchase money completed

**Organiser ID.** An organiser needs a valid ID flag to open an order. The contract stores the flag's expiry time and no personal data.

**Guaranteed refund.** `guaranteed_refund_bps` returns the live share of purchase money that waiting fans would get back. With an 80% deposit it starts at 80% and rises as parcels complete.

**Unused group shipping.** The organiser can return it before the first parcel is posted or settled. Fans share it by what they paid for shipping.

**Home postage.** Requests are blocked until the attestor has confirmed the box. Recording a new box photo means it has to be confirmed again. Paid postage is released for up to 10 parcels at a time. The next batch unlocks when the previous one has tracking. A fan who has not paid 21 days after the request loses protection on that parcel and gets the locked fees back.

**Disputes.** A fan can dispute a parcel that is marked delivered until it completes, or from 45 days after tracking if it is not. Only that fan's share is frozen. The resolver has 14 days to decide. Without a decision, the organiser wins if the parcel was marked delivered, otherwise the fan is refunded. A refund is the fan's locked fees plus deposit money. The deposit part is limited to the fan's proportional share of what is left, and to the purchase money they paid.

**Rejected tracking.** The attestor can reject tracking of a parcel that is not marked delivered. The parcel goes back to waiting, so the default rule applies to it again. Postage already released for it is not released a second time. If the order has already defaulted, the fan is refunded from the deposit right away.

**Never delivered.** If a parcel is not marked delivered in the 90 days after tracking, anyone can trigger the fan's refund from the deposit, on the same terms as a dispute refund.

**Default.** If protected parcels still have no tracking 7 days after the ship-by date, anyone can declare a default. Those fans get back their locked fees, unreleased postage and a proportional share of the deposit, never more than the purchase money they paid. Parcels in the post or in dispute keep their share reserved. The organiser's part of the deposit is used first, then the backers' part. The organiser can never open another order.

**Extension.** The ship-by date can move once, by up to 30 days, even past the 180 day limit, if fans holding more than half the units approve.

**Cancelling.** After release and before the first parcel is posted, the organiser can cancel by returning all purchase money and any postage already released. Fans are refunded in full and the deposit goes back.

**Proof hashes.** The organiser can record hashes of the receipt and the box photo. They never release money.

## Fees

| Fee | Amount | When it is paid out |
|---|---|---|
| Organiser fee | Set per unit, at most 15% of purchase money | When that fan's parcel completes |
| App fee | 2% of purchase money | When that fan's parcel completes |
| Backer earnings | 40% of the organiser fee x the share of the deposit they funded | When the order closes |

Backer earnings come out of the organiser fee. Fans do not pay extra for them.

## The attestor and resolver keys

The attestor and the resolver are each a small contract called control-account. It holds two public keys and checks ML-DSA-65 signatures, a post-quantum signature standard (FIPS 204) that Stellar contracts can verify since Protocol 30.

- **Active key.** It can only authorise the functions named when the account was deployed. For the attestor these are `set_id_flag`, `confirm_box`, `mark_delivered` and `reject_tracking`. For the resolver it is `resolve_dispute`. Everything else is refused, including token transfers and changing keys.
- **Recovery key.** It can only replace the active key or itself. It cannot do the attestor's or the resolver's work.

Each key change emits an event with the SHA-256 hash of the new key. The control-account has no upgrade function, and its function list cannot change.

What this does and does not protect:

- It protects only the two control keys.
- Fans, organisers and backers use their own accounts, and those do not use post-quantum signatures. The account that pays the network fee for the attestor and resolver doesn't either.
- Whoever holds these keys is still trusted. A stolen or dishonest key can do everything its role allows.
- It is unaudited.

## Run it

You need Rust, Node.js 22.12 or newer and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30 or newer.

```bash
npm run demo
```

This builds the contracts, deploys them to testnet with a mock USDC, runs four orders and replaces the attestor's active key. It creates new test accounts each time and keeps their keys in memory only. The contract IDs and transaction links are written to [DEPLOYMENTS.md](DEPLOYMENTS.md).

The demo contract uses windows of seconds and minutes instead of days. They are set at deployment and cannot be changed later. `get_config` shows them and sets `demo_windows` to true.

The contract tests run with `cargo test`, and `npm run typecheck` checks the client.

## What is in the repo

| Path | Contents |
|---|---|
| [contracts/fan-orders](contracts/fan-orders) | The order contract |
| [contracts/control-account](contracts/control-account) | The account contract for the attestor and the resolver |
| [contracts/mock-usdc](contracts/mock-usdc) | Mock USDC for the demo, built on the OpenZeppelin fungible token |
| [client/src](client/src) | TypeScript client covering every contract function, using Stellar RPC |
| [demo](demo) | The four demo orders and the key replacement |

## Who controls the money

The contract has no upgrade function and no function that lets an admin withdraw funds. The attestor and resolver accounts, app wallet, accepted tokens and time windows are fixed at deployment. Only the keys inside the attestor and resolver accounts can be replaced. Each order keeps its own count of money in and money out, and a payout can never exceed what that order still holds.

If the token refuses a payment to one account, the amount is kept as a credit that `claim_credit` sends later. One broken account cannot block refunds for the others.

## Limits

- The attestor and the resolver are trusted keys. The attestor sets ID flags, confirms boxes, marks parcels delivered and rejects tracking. A dishonest attestor could approve fake IDs or boxes, mark parcels delivered that are not, or reject real tracking. If the attestor stops working, parcels that fans do not confirm end in a refund. A dishonest resolver could decide disputes wrongly. A lost or stolen active key can be replaced with the recovery key. A lost recovery key cannot be restored, and a stolen one gives full control of that role.
- The function list of a control-account is a list of names. It does not tie the active key to one fan-orders contract.
- The contracts are unaudited and run on testnet only.
- An organiser could build a fake record with their own buyer accounts, which raises their cap and lowers their deposit.
- The contract cannot check that a tracking hash belongs to a real parcel. A false one delays the refund until the attestor rejects it, the fan can open a dispute, or 90 days pass.
- The guaranteed refund can be below 100%. If nothing is posted, an 80% deposit returns 80% of purchase money plus the locked fees.
- An order holds at most 200 fans and 10 backers. Each fan joins once and gets one parcel.

## What makes this different

The shop never joins the app, so fans can order from any shop. The organiser must lock a deposit before receiving the money, and every order shows the minimum refund fans get if the organiser disappears. Backers can help an organiser fund the deposit, and home postage has a maximum shown before anyone joins.
