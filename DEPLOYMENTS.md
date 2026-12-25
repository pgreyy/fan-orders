# Testnet deployment

Written by `npm run demo` on 2026-12-25. Stellar **testnet** only.

**Demo deployment with short time windows.** They were set when the contract was deployed and `get_config` reports `demo_windows: true`. The standard windows are in the README.

| Contract | ID |
|---|---|
| fan-orders | [CAR53CK3DH4RQ4DKCV7PS5VUFE5DBGE7Y3XQS2JKVHWVGBK2OMXE4AUB](https://stellar.expert/explorer/testnet/contract/CAR53CK3DH4RQ4DKCV7PS5VUFE5DBGE7Y3XQS2JKVHWVGBK2OMXE4AUB) |
| control-account for the attestor | [CBQQ6IRQ6QT3FWF6GCL443KVS7SKH4LA2O3BUC6LQRY2NC4YMKYWBNFE](https://stellar.expert/explorer/testnet/contract/CBQQ6IRQ6QT3FWF6GCL443KVS7SKH4LA2O3BUC6LQRY2NC4YMKYWBNFE) |
| control-account for the resolver | [CDTYANNEA6HHLK4LJF66XOL4EPSEL2GE3A54MID4NQH2GQ2QIN24XPSM](https://stellar.expert/explorer/testnet/contract/CDTYANNEA6HHLK4LJF66XOL4EPSEL2GE3A54MID4NQH2GQ2QIN24XPSM) |
| MOCK USDC, a test token with no value | [CAWEKOBQWGNEBDJEUIWAK2K56LTTD467YXIXFE5CVMU4JG6OPTNFFW7L](https://stellar.expert/explorer/testnet/contract/CAWEKOBQWGNEBDJEUIWAK2K56LTTD467YXIXFE5CVMU4JG6OPTNFFW7L) |

| Deployment step | Transaction |
|---|---|
| Upload fan-orders Wasm (`e87590c12297487e2ba6efedd54123c2530daf732c745e122eb3115f2c435c93`) | [90946626bbb14925e42fbc9d7a13154c8d2e7aa349664b5408bd90baee46ca04](https://stellar.expert/explorer/testnet/tx/90946626bbb14925e42fbc9d7a13154c8d2e7aa349664b5408bd90baee46ca04) |
| Deploy fan-orders | [14eca0565a93bc472cd438d2f4bb212efb1bb297225e26d4235637b1f442f025](https://stellar.expert/explorer/testnet/tx/14eca0565a93bc472cd438d2f4bb212efb1bb297225e26d4235637b1f442f025) |
| Upload control-account Wasm (`27da05c6a7e4b3a0343521e2afc0305665312c9d3a9ff07aa1fafa95d25eeca5`) | [a3d965b060f337b4fad71c409f840aa6530e427a08d1b5b3c9fd7755da6e8b49](https://stellar.expert/explorer/testnet/tx/a3d965b060f337b4fad71c409f840aa6530e427a08d1b5b3c9fd7755da6e8b49) |
| Deploy attestor control-account | [367235825ca8c01d0ceb42b29423222eea7e858378d7efb0b8722ad7ae62e898](https://stellar.expert/explorer/testnet/tx/367235825ca8c01d0ceb42b29423222eea7e858378d7efb0b8722ad7ae62e898) |
| Deploy resolver control-account | [fe56e6d27ffd16036ed987d7a65f40bd797a750cf25fd35a63c2467615fd54fa](https://stellar.expert/explorer/testnet/tx/fe56e6d27ffd16036ed987d7a65f40bd797a750cf25fd35a63c2467615fd54fa) |
| Deploy mock USDC | [83c19a8e11336b5372c3d48f587392649f872c2d2e48b97ab7001be0f733e67c](https://stellar.expert/explorer/testnet/tx/83c19a8e11336b5372c3d48f587392649f872c2d2e48b97ab7001be0f733e67c) |

| Demo window | Seconds |
|---|---|
| lock_deposit | 120 |
| pay_postage | 300 |
| delivered_complete | 120 |
| dispute_from | 120 |
| undelivered_refund | 600 |
| resolve | 120 |
| default_grace | 20 |
| max_extension | 300 |

Amounts are in mock USDC. Every fan pays 20 purchase money, 2 organiser fee and 0.4 app fee.

## Order A: minimum missed, everyone refunded

Order number 1. 3 of 10 needed fans joined. All 3 got their full 22.4 back. Money in 67.2 = money out 67.2.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 10 fans): K-pop album 18 + 2 group shipping | [3c4daa05d34d…](https://stellar.expert/explorer/testnet/tx/3c4daa05d34df6fd28f37bc405370999c22a646af4bde4763a19c4e6747fe33b) |
| 3 fans join, 22.4 each (first of 3 transactions) | [f9c150145f6b…](https://stellar.expert/explorer/testnet/tx/f9c150145f6b695c73658842d22531efe85517832460a37e6726554ad4802b22) |
| A fan triggers the refunds for everyone | [643dbbb3beeb…](https://stellar.expert/explorer/testnet/tx/643dbbb3beeb862f7a87abdec334b99b247e98efb8f7c3dc5cffdbee90984d46) |

## Order B: successful, 20 fans and one backer

Order number 3. All 20 parcels completed. The backer got the 160 deposit back plus 8. The organiser's next cap is 800. Money in 828 = money out 828.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 20 fans): K-pop album 18 + 2 group shipping | [7018d64d4436…](https://stellar.expert/explorer/testnet/tx/7018d64d44364b295d14692869303fcaa8d4d1eda36313594a90057045d017f0) |
| 20 fans join, 22.4 each (first of 20 transactions) | [11c6876f8274…](https://stellar.expert/explorer/testnet/tx/11c6876f8274bf73fa6de54793a8352d3baf8e548e2d7e898d3f7642967f6279) |
| Backer puts 160 into the deposit | [e391c595b270…](https://stellar.expert/explorer/testnet/tx/e391c595b27047953385d69a985744da6c34a85c8508fc5979885042721db3fa) |
| Organiser puts 160 into the deposit, which releases the purchase money | [b62d151d192a…](https://stellar.expert/explorer/testnet/tx/b62d151d192a9bf49b52239a125e9205410e3df78cfcca3fb01e34091678ad52) |
| Receipt hash recorded | [26e4b98e9eed…](https://stellar.expert/explorer/testnet/tx/26e4b98e9eedd4dbda11b2b6d66e05545aec38def420ff9da4c6c9172fe40d83) |
| Box photo hash recorded | [05a7aeca9fbc…](https://stellar.expert/explorer/testnet/tx/05a7aeca9fbc16323a7c3defd812be04702679ccbe175b8662818eb6fde5a107) |
| Attestor confirms the box | [eb0c1e104f37…](https://stellar.expert/explorer/testnet/tx/eb0c1e104f3701e6d2bcadf7a65d179c8e246b959425615319a79874c09e7a9e) |
| Organiser requests 3 home postage from 20 fans | [45398f2ce3ea…](https://stellar.expert/explorer/testnet/tx/45398f2ce3ea8fa87ba292c7dd4f453f16f3b5b0a3eb58988993979f5b62fd1d) |
| 20 fans pay postage (first of 20 transactions) | [f2be02c86b8d…](https://stellar.expert/explorer/testnet/tx/f2be02c86b8d265fa857aeaccfe23f56125ab95a94cda549911f68380a7377d8) |
| Postage released for 10 parcels | [9c0da6c799ed…](https://stellar.expert/explorer/testnet/tx/9c0da6c799ed7669b9414750cba4cc6149cd80fa2baf0c1d2a79ded828127d04) |
| Organiser submits tracking for 10 parcels | [82a79c1e972a…](https://stellar.expert/explorer/testnet/tx/82a79c1e972a29f44d7af3a138ff68f06ce27ca7fd36ccbf8c75f151efb62332) |
| Postage released for 10 parcels | [8951812759fd…](https://stellar.expert/explorer/testnet/tx/8951812759fd073bc001adbfefc7ae29b283c3744153fc404103de5b25fbf831) |
| Organiser submits tracking for 10 parcels | [867c96a4d637…](https://stellar.expert/explorer/testnet/tx/867c96a4d6378011781e5dc24bc0618033ec9e21ff6ee1fbfbab72f3e6992d53) |
| 20 fans confirm their parcels (first of 20 transactions) | [a88494cfd8ec…](https://stellar.expert/explorer/testnet/tx/a88494cfd8ec47823d57797ec9fa4a97b246e5b1781ac5b2ab5487a60c0ddb3b) |
| Order closed, deposit returned to its owners | [698b311cf77c…](https://stellar.expert/explorer/testnet/tx/698b311cf77c6188b79e1ea41d2b8fdaa423a921710d15fceaa2b7e7ee9b562e) |

## Order C: one disputed parcel, refunded

Order number 2. 4 parcels completed. The disputing fan got 20 plus 2.4 locked fees back. Money in 192 = money out 192.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 5 fans): K-pop album 18 + 2 group shipping | [06f52c886035…](https://stellar.expert/explorer/testnet/tx/06f52c8860350e26afac1450380fc65c940a4bbb14456c4641e2556d232b22e7) |
| 5 fans join, 22.4 each (first of 5 transactions) | [358d6d1198b1…](https://stellar.expert/explorer/testnet/tx/358d6d1198b1f7161b29faa62da5457518229638942faa32beb0c3a452228430) |
| Organiser puts 80 into the deposit, which releases the purchase money | [4fb69228bb1d…](https://stellar.expert/explorer/testnet/tx/4fb69228bb1db9322c82998047b8e73aef39a9cc4dcc3f93db4236832e58e5e2) |
| Organiser submits tracking for 5 parcels | [23d066d9c234…](https://stellar.expert/explorer/testnet/tx/23d066d9c23445a4b133c20e2f891a7cbedde01ba48655743f86dc101dade206) |
| 4 fans confirm their parcels (first of 4 transactions) | [90f8a524f0f4…](https://stellar.expert/explorer/testnet/tx/90f8a524f0f4a969dd3a59c567d27666513e16c0ae0d07f8c4a961a3217bf56a) |
| Attestor marks the last parcel delivered | [bbf2ff1ff576…](https://stellar.expert/explorer/testnet/tx/bbf2ff1ff576e5ad16a44b8a771f06a13f17e190fb80958c096ba9df348689a0) |
| Fan disputes the parcel | [575f57d9cf4f…](https://stellar.expert/explorer/testnet/tx/575f57d9cf4f90841217c4fc523c295f5221656552e86de578e393f43bdd618b) |
| Resolver decides for the fan, refund paid from the deposit | [5a3893674be8…](https://stellar.expert/explorer/testnet/tx/5a3893674be871c9a2d0b27c03e7304db174e28b21fb56192751d9a94a2d0cd5) |
| Order closed, deposit returned to its owners | [71599fb4677c…](https://stellar.expert/explorer/testnet/tx/71599fb4677c81e8ca80db9d5834bc10036a767b0bdec14e2c8571b482dbb16b) |

## Key replacement: attestor's active key

The recovery key replaced the active key. The old key was refused and the new key was accepted. The new key also confirmed the box in order D.

| Step | Transaction |
|---|---|
| Recovery key replaces the active key | [843c525d636a…](https://stellar.expert/explorer/testnet/tx/843c525d636a57270c4f9b6aa4ba83f502f6e226d8ceb2530756def7e9d32d20) |
| Old key signs an ID flag: refused, the transaction failed | [9a5f197fc2c4…](https://stellar.expert/explorer/testnet/tx/9a5f197fc2c4b3fa4d6bcd88a5857c8a3d4db75b17831f6437af86cb0308494b) |
| New key signs the same ID flag: accepted | [e040abbaf742…](https://stellar.expert/explorer/testnet/tx/e040abbaf742434a3764440c97700deddd39217db7aebe90ffd619576f53e83a) |

## Order D: organiser from order B vanishes after 8 of 40 parcels

Order number 4. 20 fans bought the K-pop album and 20 the sealed Japanese card box, 20 per fan either way. Guaranteed refund was 80% at the start and 100% after 8 parcels. Each of the other 32 fans got the full 20 back, plus 2.4 locked fees and 3 unreleased postage. The organiser can never open another order. Money in 1656 = money out 1656.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 40 fans): K-pop album 18 + 2 group shipping, sealed Japanese card box 17 + 3 group shipping | [2a227b39f932…](https://stellar.expert/explorer/testnet/tx/2a227b39f932a92f948d5d5b63aefe71abd100dc05c9039acf05966148d7ff93) |
| 40 fans join, 22.4 each (first of 40 transactions) | [ef9fbffff938…](https://stellar.expert/explorer/testnet/tx/ef9fbffff938f201ae45b449f28de5f49c5e5dd4b6420c73de498a1f73bd24dc) |
| Organiser puts 640 into the deposit, which releases the purchase money | [60915b35b391…](https://stellar.expert/explorer/testnet/tx/60915b35b3912f16e0c01e1618f69fddb27c95237817a24728855f54d1f952a4) |
| Box photo hash recorded | [a1160e15657f…](https://stellar.expert/explorer/testnet/tx/a1160e15657f2fd8e5f2b06d88a86c163ff2486ebed461ceddd1d7091e6e8a9e) |
| Attestor confirms the box | [ce79b2a025c3…](https://stellar.expert/explorer/testnet/tx/ce79b2a025c339e8a5e28b437c29dba4eb4283c19c43c558d1fdc0eae957cb36) |
| Organiser requests 3 home postage from 20 fans | [ef06d2d6c60a…](https://stellar.expert/explorer/testnet/tx/ef06d2d6c60ae4abc0cca48af9fbc2d976239d4caa2d85131402c20b6ae2d594) |
| Organiser requests 3 home postage from 20 fans | [70ad455c74e5…](https://stellar.expert/explorer/testnet/tx/70ad455c74e54dfe810a5213b1538a04691a6fda7b1ef06506ace76c72010b3b) |
| 40 fans pay postage (first of 40 transactions) | [c9d8d6dd2aa2…](https://stellar.expert/explorer/testnet/tx/c9d8d6dd2aa2fe5da016709818cca100b48977776b6f08a4294c952aed3214d9) |
| Postage released for 8 parcels | [d5dea5f169c9…](https://stellar.expert/explorer/testnet/tx/d5dea5f169c9c2195caae4ea07bcd894aa12391e98c5ee2e42f6c16381eb460d) |
| Organiser submits tracking for 8 parcels | [6deefb914469…](https://stellar.expert/explorer/testnet/tx/6deefb914469ef054e3af14ccc7d4f2f8de14ddcc34991d622fcf102aebf9975) |
| 8 fans confirm their parcels (first of 8 transactions) | [f4332a2a27a0…](https://stellar.expert/explorer/testnet/tx/f4332a2a27a0456062a44c15ae1b6e613428f8390e8da8115de798ad4289eacc) |
| A waiting fan declares the default | [a537ca41bc99…](https://stellar.expert/explorer/testnet/tx/a537ca41bc9960d4431a5b6a7d7de82f5e9dd58c35836b4b5d35be60fa0b8a73) |
| Default batch 1 | [d5ffb7a39c77…](https://stellar.expert/explorer/testnet/tx/d5ffb7a39c7744b0b4acbb924defb37dfb06a61299d487e925a12a713e12d22d) |
| Default batch 2 | [3db28fcddc42…](https://stellar.expert/explorer/testnet/tx/3db28fcddc42d670fe39761bd835fbee264dfa478498220a0d8fd2fb4a8208b0) |
| Default batch 3 | [eedd277f8de3…](https://stellar.expert/explorer/testnet/tx/eedd277f8de3322318d52d28a62868a1546d06e428597dd08a4e86bdc7e81aed) |
| Default batch 4, all fans paid | [16552bd68b65…](https://stellar.expert/explorer/testnet/tx/16552bd68b65aa88fa91e90786dad50d7ec5d8c4374faa70980fa2a7e251a307) |
| Order closed, deposit returned to its owners | [7916e5af4ec0…](https://stellar.expert/explorer/testnet/tx/7916e5af4ec07ca3ebe6628232041245cba58808fa153bf71cc00e69374ded79) |
