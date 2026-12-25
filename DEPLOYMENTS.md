# Testnet deployment

Written by `npm run demo` on 2026-12-25. Stellar **testnet** only.

**Demo deployment with short time windows.** They were set when the contract was deployed and `get_config` reports `demo_windows: true`. The standard windows are in the README.

| Contract | ID |
|---|---|
| fan-orders | [CDKP6XPUEUMP2O3SLTC7WOR26UFMC6DXDVHVVY4CC52HODVMI7O76GRL](https://stellar.expert/explorer/testnet/contract/CDKP6XPUEUMP2O3SLTC7WOR26UFMC6DXDVHVVY4CC52HODVMI7O76GRL) |
| MOCK USDC, a test token with no value | [CBD26YFBNY52SEMQM7GFKDTAATQLOQWAERDMN3N2MIFJYSBMHSOFMIG7](https://stellar.expert/explorer/testnet/contract/CBD26YFBNY52SEMQM7GFKDTAATQLOQWAERDMN3N2MIFJYSBMHSOFMIG7) |

| Deployment step | Transaction |
|---|---|
| Upload fan-orders Wasm (`e87590c12297487e2ba6efedd54123c2530daf732c745e122eb3115f2c435c93`) | [ddb7cff0966a06dcac2c10f5d01bc25426d5f42bbbfbaace0143d4d3cca23b1d](https://stellar.expert/explorer/testnet/tx/ddb7cff0966a06dcac2c10f5d01bc25426d5f42bbbfbaace0143d4d3cca23b1d) |
| Deploy fan-orders | [f382089192266a0a576042e92828ba1076f6dc0c6b0866a4c68d6fa77b9b8fbe](https://stellar.expert/explorer/testnet/tx/f382089192266a0a576042e92828ba1076f6dc0c6b0866a4c68d6fa77b9b8fbe) |
| Deploy mock USDC | [8fc41558326ed84b73335c069ca779839fa2e37e7b82f526d73857459f7f9cb0](https://stellar.expert/explorer/testnet/tx/8fc41558326ed84b73335c069ca779839fa2e37e7b82f526d73857459f7f9cb0) |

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
| Organiser opens the order (minimum 10 fans): K-pop album 18 + 2 group shipping | [0a54681a9b01…](https://stellar.expert/explorer/testnet/tx/0a54681a9b0179ba153449fea72c2fd3721233fe5289ea5969c072fba70a8a50) |
| 3 fans join, 22.4 each (first of 3 transactions) | [792c17ace17d…](https://stellar.expert/explorer/testnet/tx/792c17ace17d03bf2bf5720c238611abb3a15c51abd850d67ed9990ca1ff7af2) |
| A fan triggers the refunds for everyone | [8af71550b90d…](https://stellar.expert/explorer/testnet/tx/8af71550b90d12e4d585b00760b85caa2ca53379c666e7211b7ed6d58a00733f) |

## Order B: successful, 20 fans and one backer

Order number 3. All 20 parcels completed. The backer got the 160 deposit back plus 8. The organiser's next cap is 800. Money in 828 = money out 828.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 20 fans): K-pop album 18 + 2 group shipping | [4d4fd1567076…](https://stellar.expert/explorer/testnet/tx/4d4fd1567076b6cbddd766917fe0b9b2e2674ca29d6cf98f887ce35c6c2868d1) |
| 20 fans join, 22.4 each (first of 20 transactions) | [8dea666bb0af…](https://stellar.expert/explorer/testnet/tx/8dea666bb0af51a22fd8553fc1f0db5b96ac9394d5ef1bf35cddc1b6b466fe80) |
| Backer puts 160 into the deposit | [853da56d78e2…](https://stellar.expert/explorer/testnet/tx/853da56d78e2f1dab14c205cbc8a4748a1721e682b8c16da0e6816559bc8bf63) |
| Organiser puts 160 into the deposit, which releases the purchase money | [bd30c40ba109…](https://stellar.expert/explorer/testnet/tx/bd30c40ba1092bf156bd216c195a28f68a2ae690d24e3c820ddaf97a1c1449e7) |
| Receipt hash recorded | [a8018446307b…](https://stellar.expert/explorer/testnet/tx/a8018446307bb7fd61f653e0ec7b74e46c64d00903b08e973f8a40316552682e) |
| Box photo hash recorded | [cc11fa838ee9…](https://stellar.expert/explorer/testnet/tx/cc11fa838ee93ca098e6ecf8460567757cb24c211167a95774fdc758ac7e29fa) |
| Attestor confirms the box | [9aba71110a62…](https://stellar.expert/explorer/testnet/tx/9aba71110a6213f29d160e770d9f8567572a6cfeb06e47310592401714d20ece) |
| Organiser requests 3 home postage from 20 fans | [39ed24fa0397…](https://stellar.expert/explorer/testnet/tx/39ed24fa0397eb28b0e63e1c259f2569b40fc87714e153d1bf13c83932b7c25f) |
| 20 fans pay postage (first of 20 transactions) | [3fbf8d54b048…](https://stellar.expert/explorer/testnet/tx/3fbf8d54b048a53c5f70bb33cc3806e46ead5adbda34f892c0e9b803de1ba387) |
| Postage released for 10 parcels | [692169f6ab32…](https://stellar.expert/explorer/testnet/tx/692169f6ab32c5cf62e3181b976b86c10cef367721276416e575cb59bd66b37f) |
| Organiser submits tracking for 10 parcels | [7c2b37beb6c8…](https://stellar.expert/explorer/testnet/tx/7c2b37beb6c83ce1e31d7dca038d8d5df9eba610d08bc39ab0ab118d37780dc4) |
| Postage released for 10 parcels | [72c204f18b76…](https://stellar.expert/explorer/testnet/tx/72c204f18b768dc6c1ce4eea0dab83689f82a65a1d9789db5659364d8aaf096a) |
| Organiser submits tracking for 10 parcels | [e886ab8f38be…](https://stellar.expert/explorer/testnet/tx/e886ab8f38be4b0956545103554199453359ebba5f7087f5cabdaaa1db687b05) |
| 20 fans confirm their parcels (first of 20 transactions) | [b87e5ff8fb7e…](https://stellar.expert/explorer/testnet/tx/b87e5ff8fb7e049ac09c3b497145301e120cdd836005b3495d57a129ed2077e1) |
| Order closed, deposit returned to its owners | [6f4c47ad2033…](https://stellar.expert/explorer/testnet/tx/6f4c47ad20336871f2898835d3a690be14c6bc9f5ba8437fb79b53abb2990c9a) |

## Order C: one disputed parcel, refunded

Order number 2. 4 parcels completed. The disputing fan got 20 plus 2.4 locked fees back. Money in 192 = money out 192.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 5 fans): K-pop album 18 + 2 group shipping | [3e0df28a0757…](https://stellar.expert/explorer/testnet/tx/3e0df28a0757f6dc840fefee07c23e384248c1469741d86f52c905c2d29db6c0) |
| 5 fans join, 22.4 each (first of 5 transactions) | [4849acd98ceb…](https://stellar.expert/explorer/testnet/tx/4849acd98ceb8a2e7d3783c6428ec3ec99e7eb6ad0a8e610331d920565498ab3) |
| Organiser puts 80 into the deposit, which releases the purchase money | [852d9943faf9…](https://stellar.expert/explorer/testnet/tx/852d9943faf9a58c0883fd80fbe7b0bfd8b6bfeed47fa23a554da9e090bb5366) |
| Organiser submits tracking for 5 parcels | [176f732f858b…](https://stellar.expert/explorer/testnet/tx/176f732f858b960380f5c9e53ff22fccb7409872790793168eea18b68e19b172) |
| 4 fans confirm their parcels (first of 4 transactions) | [894484fba5fd…](https://stellar.expert/explorer/testnet/tx/894484fba5fd87738f8b50cd7ef1648a13970a85396433c6a0f04b623d707d38) |
| Attestor marks the last parcel delivered | [5814982f57ed…](https://stellar.expert/explorer/testnet/tx/5814982f57ed8338256521072455149e9ca41b066c256864c4739191d8a4ffa6) |
| Fan disputes the parcel | [11cc0c958e28…](https://stellar.expert/explorer/testnet/tx/11cc0c958e2884833bbac776cb4b4374762625b3ce29d344fe2867dfa4ae9ec2) |
| Resolver decides for the fan, refund paid from the deposit | [132db721f09c…](https://stellar.expert/explorer/testnet/tx/132db721f09c4cff94c319d77464e7527785ca2f76eca75b17dafd3f1a1d0791) |
| Order closed, deposit returned to its owners | [e21a7ceae102…](https://stellar.expert/explorer/testnet/tx/e21a7ceae10237bbda35fe89759a3d65146b5192cf6b68b49df01974251667fb) |

## Order D: organiser from order B vanishes after 8 of 40 parcels

Order number 4. 20 fans bought the K-pop album and 20 the sealed Japanese card box, 20 per fan either way. Guaranteed refund was 80% at the start and 100% after 8 parcels. Each of the other 32 fans got the full 20 back, plus 2.4 locked fees and 3 unreleased postage. The organiser can never open another order. Money in 1656 = money out 1656.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 40 fans): K-pop album 18 + 2 group shipping, sealed Japanese card box 17 + 3 group shipping | [6b9c1eecbc2d…](https://stellar.expert/explorer/testnet/tx/6b9c1eecbc2d673d482c8cedd013ed5039fb488e85a76113d41205641e027d22) |
| 40 fans join, 22.4 each (first of 40 transactions) | [5f9ef6687823…](https://stellar.expert/explorer/testnet/tx/5f9ef6687823bc537538d632772e7ff6e17fce795924d631d4262106b3b942a8) |
| Organiser puts 640 into the deposit, which releases the purchase money | [514d5af6371f…](https://stellar.expert/explorer/testnet/tx/514d5af6371f47aadbfcb6d8931af132ce6c84a4b79895ec8227091bdda9d15f) |
| Box photo hash recorded | [8da4544d4b37…](https://stellar.expert/explorer/testnet/tx/8da4544d4b375337a034a0d55eb5d3f6a96605e2552cb8faa2943d0c9e2877b7) |
| Attestor confirms the box | [a80539755df7…](https://stellar.expert/explorer/testnet/tx/a80539755df774b98a5ccc195f6cfa69399642a4ebe0d42a67b8692c77f53e9b) |
| Organiser requests 3 home postage from 20 fans | [9940f9e8f619…](https://stellar.expert/explorer/testnet/tx/9940f9e8f619dd1164deb24a08066e96bcb5ca3b1d0e386f0de136190a5125ba) |
| Organiser requests 3 home postage from 20 fans | [e1f6aba8ef04…](https://stellar.expert/explorer/testnet/tx/e1f6aba8ef04f6686c387c87ec5744140a25e057caa7645ec2f22aaa4bb8d0e4) |
| 40 fans pay postage (first of 40 transactions) | [690653e21c3c…](https://stellar.expert/explorer/testnet/tx/690653e21c3c35e401b67ce0729976291b3d8899ef2c1d5588789f8a7df709f2) |
| Postage released for 8 parcels | [50576e6692d5…](https://stellar.expert/explorer/testnet/tx/50576e6692d5697157e5f8f6adacb9779544d17e4e791970b89ec6cfec62f817) |
| Organiser submits tracking for 8 parcels | [4ab1f3327a15…](https://stellar.expert/explorer/testnet/tx/4ab1f3327a1526a432e85e44b2d1ff3db8c928c12bfeee1843294a93539cc8e5) |
| 8 fans confirm their parcels (first of 8 transactions) | [933e48812a07…](https://stellar.expert/explorer/testnet/tx/933e48812a07674f4539befc6f8ee6b4246408e90d36414159d0fa8ddc90359e) |
| A waiting fan declares the default | [cd6325168602…](https://stellar.expert/explorer/testnet/tx/cd6325168602846c920abffe4320209b52195836716a703d1b33c796234b6bca) |
| Default batch 1 | [6c4b0bf9d96f…](https://stellar.expert/explorer/testnet/tx/6c4b0bf9d96f0d9736a4dfda8891aef789b80177a83ec295a6a649d78d1882a9) |
| Default batch 2 | [2569d442db3d…](https://stellar.expert/explorer/testnet/tx/2569d442db3d1e92b9c893f2e276dcb180740a28aa328f54dd494da1220340ce) |
| Default batch 3 | [c90b583d007d…](https://stellar.expert/explorer/testnet/tx/c90b583d007da051796d6e209308aaeb55896c4d54b3b574c80819014f08279d) |
| Default batch 4, all fans paid | [2f819ade59c7…](https://stellar.expert/explorer/testnet/tx/2f819ade59c78a6ca91b42b8d3c584a47006d30018d6c3ac2b23e5b179897706) |
| Order closed, deposit returned to its owners | [b45395277722…](https://stellar.expert/explorer/testnet/tx/b45395277722ccc68730906dfe7e05aac87fe475c25a2146eb48c8af49e86a13) |
