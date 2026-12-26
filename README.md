<picture><source media="(prefers-color-scheme: dark)" srcset="logo/kachee-dark.svg"><img src="logo/kachee.svg" alt="Kachee logo" width="72"></picture>

# Kachee

Group orders for fans, with a deposit from the organiser. Live at [kachee.greyy.cc](https://kachee.greyy.cc).

- Fans in many countries order K-pop albums, light sticks or sealed Japanese card boxes together, from any shop in Korea or Japan.
- The organiser locks a deposit before touching the fans' money: 100% of the order, then 85% after 10 completed orders and 70% after 20.
- If the organiser disappears, the fans who are still waiting are paid from that deposit.
- Every order shows the least a fan gets back, before they join.
- Fans sign up with Google, or with a fingerprint, face or screen lock, and pay in their own test currency.

**Testnet only. Unaudited. Do not use it with real money.** The site uses test money and fixed test exchange rates. The starting orders were made by test accounts, with real transactions on Stellar testnet. The ID check and the box check are automatic in this version, so they prove nothing about a person or a parcel.

## How it uses Stellar

| Part | What it does |
|---|---|
| [fan-orders](contracts/fan-orders) contract | Holds every payment and deposit and applies the refund rules. No admin can withdraw from it. |
| Fingerprint, face or screen lock accounts | Each person gets a smart account controlled by a passkey, made with the [Smart Account Kit](https://github.com/stellar/smart-account-kit). There is no seed phrase. |
| Google accounts | People who log in with Google get a normal Stellar account. [Privy](https://www.privy.io) holds its key, and only the person's own login can sign with it. The site checks Privy's login token on its server and shows the exact amount before money moves. |
| Sponsored fees | The site sends signed calls through [OpenZeppelin Channels](https://docs.openzeppelin.com/relayer/guides/stellar-channels-guide), which pays the network fee, so nobody needs XLM. The relay route only accepts new passkey accounts and calls to the two Kachee contracts, signed by a contract account or by a Google user's account that the site made. |
| [exchange](contracts/exchange) contract | Swaps test naira, euros, pounds, pesos, reais, won or yen for test dollars and joins the order in the same transaction, with one fingerprint, face or screen lock check, or one confirm step for Google accounts. It also leaves an order and changes the refund in one transaction. Other refunds arrive in test dollars, and the site can change them in a second transaction right after. |
| [control-account](contracts/control-account) contracts | Hold post-quantum ML-DSA-65 keys for the attestor and the resolver. |

The contract addresses the site uses are in [web/src/config/testnet.json](web/src/config/testnet.json).

## How an order runs

"Purchase money" means item prices plus group shipping.

1. The organiser opens an order with up to 8 items, a minimum number of units, a join deadline and a ship-by date. The organiser also sets how long the deposit may take after the join deadline: between 3 and 60 days. The join deadline is at most 60 days after opening, and the ship-by date at most 180 days after the join deadline.
2. Fans join and pay purchase money and fees into the contract. Until the join deadline they can leave with a full refund.
3. If the minimum is missed at the deadline, anyone can trigger full refunds.
4. If the minimum is met, the deposit has to be complete within the time the order set. Backers may fund up to a quarter of it. If it is not complete in time, anyone can trigger full refunds.
5. Once the deposit is complete, the purchase money goes to the organiser. All fees stay locked.
6. When the box arrives, the organiser records a hash of the box photo and the attestor confirms the box. Only then can the organiser ask fans for home postage.
7. The organiser posts the parcels and submits a tracking hash for each one.
8. A parcel completes when the fan confirms it, or 7 days after it is marked delivered. That fan's fees are then released.
9. When every parcel is settled, anyone can close the order. The remaining deposit goes back to its owners.

## The rules

**Deposit.** 100% of purchase money for the first 10 orders. It drops to 85% after 10 completed orders and 70% after 20, and never goes lower.

**Backers.** Once joining has closed, up to 10 backers can put money into a deposit. Together they cover at most 25% of it, and each puts in at least 5% or all that is missing. They cannot take it out early. If the deposit is not complete in time or the order is cancelled, they get all of it back. When the order ends they are paid before the organiser, and the contract keeps what each one got. If the organiser vanishes, fans are paid first, so backers can lose everything they put in.

**Order cap.** The cap is twice the organiser's largest completed order, never below 500 USDC and never above 5,000 USDC. It covers the purchase money of all the organiser's orders together, except orders that are closed or refunded.

**No minimum order size.** Organisers can open orders of any total up to their cap. Small orders work the same way and have the same protection.

**Building a record.** An order counts towards the organiser's record, which sets the cap and the deposit percentage, when all of these are true:

- at least 5 parcels completed
- at least 50 USDC of purchase money completed
- more than half of the order's purchase money completed

**Organiser ID.** An organiser needs a valid ID flag to open an order. The contract stores the flag's expiry time and no personal data.

**Guaranteed refund.** `guaranteed_refund_bps` returns the live share of purchase money that waiting fans would get back. With a 100% deposit it stays at 100%. With a smaller one it starts at that percentage and rises as parcels complete. Home postage that was already released to the organiser is not part of it.

**Unused group shipping.** The organiser can return it before the first parcel is posted or settled. Fans share it by what they paid for shipping.

**Home postage.** Requests are blocked until the attestor has confirmed the box. Recording a new box photo means it has to be confirmed again. Paid postage is released for up to 10 parcels at a time. The next batch unlocks when the previous one has tracking. A fan who has not paid 21 days after the request loses protection on that parcel and gets the locked fees back.

**Disputes.** A fan can dispute a parcel that is marked delivered until it completes, or from 45 days after tracking if it is not. Only that fan's share is frozen. The resolver has 14 days to decide. Without a decision, the organiser wins if the parcel was marked delivered, otherwise the fan is refunded. A refund is the fan's locked fees plus deposit money. The deposit part is limited to the fan's proportional share of what is left, and to the purchase money they paid.

**Rejected tracking.** The attestor can reject tracking of a parcel that is not marked delivered. The parcel goes back to waiting, so the default rule applies to it again. Postage already released for it is not released a second time. If the order has already defaulted, the fan is refunded from the deposit right away.

**Never delivered.** If a parcel is not marked delivered in the 90 days after tracking, anyone can trigger the fan's refund from the deposit, on the same terms as a dispute refund.

**Default.** If protected parcels still have no tracking 7 days after the ship-by date, anyone can declare a default. Those fans get back their locked fees, unreleased postage and a proportional share of the deposit, never more than the purchase money they paid. Parcels in the post or in dispute keep their share reserved. The organiser's part of the deposit is used first, then the backers' part. The organiser can never open another order.

**Extension.** The ship-by date can move once, by up to 30 days (60 minutes on the test website), even past the 180 day limit, if fans holding more than half the units approve.

**Cancelling.** After release and before the first parcel is posted, the organiser can cancel by returning all purchase money and any postage already released. Fans are refunded in full and the deposit goes back.

**Proof hashes.** The organiser can record hashes of the receipt and the box photo. They never release money.

## Fees

| Fee | Amount | When it is paid out |
|---|---|---|
| Organiser fee | Set per unit, at most 15% of purchase money | When that fan's parcel completes |
| App fee | 2% of purchase money | When that fan's parcel completes |
| Backer earnings | 60% of the organiser fee x the share of the deposit they funded | When the order closes |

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

### The contract demo

```bash
npm run demo
```

This builds the contracts, deploys them to testnet with a mock USDC, runs four orders and replaces the attestor's active key. It creates new test accounts each time and keeps their keys in memory only. The contract IDs and transaction links are written to [DEPLOYMENTS.md](DEPLOYMENTS.md).

### The website

```bash
npm install
npm run deploy:site
npm run seed:site
npm run dev:web
```

`deploy:site` puts a new set of contracts on testnet. `npm run deploy:site -- --keep` replaces only the order and exchange contracts and keeps the test currencies and keys, so balances stay. Order numbers go on from the next thousand, so an old link cannot open a new order. `seed:site` creates the database tables, the test accounts and the starting orders, and takes about 25 minutes because it waits for a real posting date to pass. The site needs a Postgres database, a private Vercel Blob store and a free Channels key. [web/.env.example](web/.env.example) lists the variables, which go in `web/.env.local`.

The demo and the website each have their own contracts, with windows of seconds and minutes instead of days. They are set at deployment and cannot be changed later. On the website the shortest time to lock a deposit is 15 minutes, and an organiser can pick up to 60 days. There, an organiser can also ask for 15, 30 or 60 more minutes to post. That is a short test window: the real design is up to 30 days. `get_config` shows them and sets `demo_windows` to true.

The contract tests run with `cargo test`, and `npm run typecheck` checks the client.

## What is in the repo

| Path | Contents |
|---|---|
| [contracts/fan-orders](contracts/fan-orders) | The order contract |
| [contracts/control-account](contracts/control-account) | The account contract for the attestor and the resolver |
| [contracts/mock-usdc](contracts/mock-usdc) | Mock USDC for the demo, built on the OpenZeppelin fungible token |
| [contracts/exchange](contracts/exchange) | Swaps a test currency for test dollars and pays the order in one transaction |
| [contracts/mock-token](contracts/mock-token) | The test currencies |
| [client/src](client/src) | TypeScript client covering every contract function, using Stellar RPC |
| [demo](demo) | The four demo orders and the key replacement |
| [web](web) | The website, in Next.js |
| [scripts](scripts) | Deployment and starting orders for the website |

## Who controls the money

The contract has no upgrade function and no function that lets an admin withdraw funds. The attestor and resolver accounts, app wallet, accepted tokens and time windows are fixed at deployment. Only the keys inside the attestor and resolver accounts can be replaced. Each order keeps its own count of money in and money out, and a payout can never exceed what that order still holds.

If the token refuses a payment to one account, the amount is kept as a credit that `claim_credit` sends later. One broken account cannot block refunds for the others.

## Limits

- The attestor and the resolver are trusted keys. The attestor sets ID flags, confirms boxes, marks parcels delivered and rejects tracking. A dishonest attestor could approve fake IDs or boxes, mark parcels delivered that are not, or reject real tracking. If the attestor stops working, parcels that fans do not confirm end in a refund. A dishonest resolver could decide disputes wrongly. A lost or stolen active key can be replaced with the recovery key. A lost recovery key cannot be restored, and a stolen one gives full control of that role.
- The function list of a control-account is a list of names. It does not tie the active key to one fan-orders contract.
- The contracts are unaudited and run on testnet only.
- The exchange uses fixed rates and test tokens that the site hands out for free. It is not a market.
- The website shows contract data. Photos, updates, questions, names and delivery addresses live in its database, and addresses are encrypted there, both the one on each order and the one a person saves for next time.
- A passkey is tied to this site's address and to the device or password manager that keeps it. Kachee has no way to recover a lost one.
- Privy holds the keys for Google accounts. Someone who loses their Google account, or whose Google account is taken over, loses control of that Kachee account too.
- Google login tokens are kept in the browser's storage, where a script running on the page could read them. Before real money is used, turn on Privy's HttpOnly cookies for the site's own domain, and make the server read the login from that cookie.
- An order that takes a long time for its deposit also makes fans wait that long for a refund if the deposit never comes. The order page shows the date.
- An organiser could build a fake record with their own buyer accounts, which raises their cap and lowers their deposit.
- The contract cannot check that a tracking hash belongs to a real parcel. A false one delays the refund until the attestor rejects it, the fan can open a dispute, or 90 days pass.
- The guaranteed refund can be below 100%. If nothing is posted, a 70% deposit returns 70% of purchase money plus the locked fees.
- With backers, an organiser who vanishes can come out ahead by up to 25% of the deposit, and that comes from the backers. Fans are still repaid, up to the minimum refund shown on the order. When the deposit is below 100%, the organiser also keeps the part of the purchase money it does not cover. In a [testnet order](https://stellar.expert/explorer/testnet/tx/0cad35436ba7691147c0e480126ee700e034e87ac32a57c7f37e77ff536260cc) with a full deposit, the organiser put in $18 and received $24 for buying, and the backer lost $6.
- Before real money is used, the backers' share of the purchase money should be held back until the purchase is proven. A receipt alone is not proof, because it can be faked.
- An order holds at most 200 fans and 10 backers. Each fan joins once and gets one parcel.

## What makes this different

The shop never joins the app, so fans can order from any shop. The organiser must lock a deposit before receiving the money, and every order shows the minimum refund fans get if the organiser disappears. Backers can help an organiser fund the deposit, and home postage has a maximum shown before anyone joins.
