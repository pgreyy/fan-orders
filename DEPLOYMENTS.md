# Testnet deployment

Written by `npm run demo` on 2026-12-25. Stellar **testnet** only.

**Demo deployment with short time windows.** They were set when the contract was deployed and `get_config` reports `demo_windows: true`. The standard windows are in the README.

| Contract | ID |
|---|---|
| fan-orders | [CAP2CEHXPNTXSC5KUZOHU6OSSFML7DWZI7CHC6CRCMGFVBFBO67AWCKJ](https://stellar.expert/explorer/testnet/contract/CAP2CEHXPNTXSC5KUZOHU6OSSFML7DWZI7CHC6CRCMGFVBFBO67AWCKJ) |
| MOCK USDC, a test token with no value | [CCZY7IO4JVEGI5WJKJG42F622F5KAGFPO452NF42EZWMARHPFTBWLO7Q](https://stellar.expert/explorer/testnet/contract/CCZY7IO4JVEGI5WJKJG42F622F5KAGFPO452NF42EZWMARHPFTBWLO7Q) |

| Deployment step | Transaction |
|---|---|
| Upload fan-orders Wasm (`4ed79072f945d31cf2b4de1b6f7a0d6d545d17704d248b2e4bc094794c343f63`) | [92408949c74ccf489aa7f5992771e1aa391e8ddab7d702b022585d2e77aa876b](https://stellar.expert/explorer/testnet/tx/92408949c74ccf489aa7f5992771e1aa391e8ddab7d702b022585d2e77aa876b) |
| Deploy fan-orders | [3e20237684d22c7a107e0680d74c26f64188620af25da777772bbb826d576441](https://stellar.expert/explorer/testnet/tx/3e20237684d22c7a107e0680d74c26f64188620af25da777772bbb826d576441) |
| Deploy mock USDC | [4d109e1f7925ca5fc7756bf93dedf13079010fea83d0cad4695d281a35ec0270](https://stellar.expert/explorer/testnet/tx/4d109e1f7925ca5fc7756bf93dedf13079010fea83d0cad4695d281a35ec0270) |

| Demo window | Seconds |
|---|---|
| lock_deposit | 120 |
| pay_postage | 300 |
| delivered_complete | 120 |
| dispute_from | 120 |
| tracking_complete | 600 |
| resolve | 120 |
| default_grace | 20 |
| max_extension | 300 |

Amounts are in mock USDC. Every fan pays 20 purchase money, 2 organiser fee and 0.4 app fee.

## Order A: minimum missed, everyone refunded

Order number 1. 3 of 10 needed fans joined. All 3 got their full 22.4 back. Money in 67.2 = money out 67.2.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 10 fans) | [fe7106be3452…](https://stellar.expert/explorer/testnet/tx/fe7106be3452f3a8b8099640462eeabebe11214e7f73fc04edab8f755b04ebb4) |
| 3 fans join, 22.4 each (first of 3 transactions) | [566f57b82a16…](https://stellar.expert/explorer/testnet/tx/566f57b82a16ebd3dae00f74acef5b410a5b27d8df8e9b213f031c5009b872fa) |
| A fan triggers the refunds for everyone | [a99d0929a7e6…](https://stellar.expert/explorer/testnet/tx/a99d0929a7e6cf72c5a4f7b33b0c29a8cf788f9490d60ed2a921f05ead08215a) |

## Order B: successful, 20 fans and one backer

Order number 3. All 20 parcels completed. The backer got the 160 deposit back plus 8. The organiser's next cap is 800. Money in 828 = money out 828.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 20 fans) | [93c54eb1e68b…](https://stellar.expert/explorer/testnet/tx/93c54eb1e68b1e1445acc605bc4b6748fb77ebe12fd326bbbabfba788bc39f48) |
| 20 fans join, 22.4 each (first of 20 transactions) | [68baa5dfe2af…](https://stellar.expert/explorer/testnet/tx/68baa5dfe2afb85850dd7ded77cecc4953e5a654c161e2f81238ecd3d7c94f26) |
| Backer puts 160 into the deposit | [1d1731ae4565…](https://stellar.expert/explorer/testnet/tx/1d1731ae4565aada23b8c2d25683a7ba0e7d28958c4a3eab406772616af8afc3) |
| Organiser puts 160 into the deposit, which releases the purchase money | [24e20685c7cd…](https://stellar.expert/explorer/testnet/tx/24e20685c7cdbd3b912a9bdc87465779e79ff9c691539befab258c963d5961bd) |
| Receipt hash recorded | [2a55531210ec…](https://stellar.expert/explorer/testnet/tx/2a55531210ec091742ac15c099c450ac6f2376042f3efc1dc57ad61c821c5682) |
| Box photo hash recorded | [e9b1df929c48…](https://stellar.expert/explorer/testnet/tx/e9b1df929c482ae3307407df6feb84fa523da7127817612add34cac904e74806) |
| Organiser requests 3 home postage from 20 fans | [ba8f27bb6386…](https://stellar.expert/explorer/testnet/tx/ba8f27bb638690ee3a641906bb931b18b3769db128c46330e25489f6d7390a9f) |
| 20 fans pay postage (first of 20 transactions) | [316a62d9a0c2…](https://stellar.expert/explorer/testnet/tx/316a62d9a0c24be474ab1ee9b8c9912ce3ead56651f21666e039872aae4d382a) |
| Postage released for 10 parcels | [7c0213886dca…](https://stellar.expert/explorer/testnet/tx/7c0213886dca7da8baf008c82ddc2f3a3b987fcef3ba2b321143d0ffd528f2aa) |
| Organiser submits tracking for 10 parcels | [b21749307fe6…](https://stellar.expert/explorer/testnet/tx/b21749307fe6e15bd6e900a4b5d49f5c10d8ac9450d3d3c8707b52b9e19ec082) |
| Postage released for 10 parcels | [93bba7dced97…](https://stellar.expert/explorer/testnet/tx/93bba7dced97c006366e31344296f8349a1d269f9b9b41f1683a7e84c2bf511a) |
| Organiser submits tracking for 10 parcels | [0e8a33080017…](https://stellar.expert/explorer/testnet/tx/0e8a33080017b26739a6a6be48fe09dd769abb769c2aa7a898e1f43b51d9fd3c) |
| 20 fans confirm their parcels (first of 20 transactions) | [a37aea92d931…](https://stellar.expert/explorer/testnet/tx/a37aea92d931ee08cbca1b1bf819d3e597af72b641b37f409c07f51f7a385585) |
| Order closed, deposit returned to its owners | [e78eae4d5b49…](https://stellar.expert/explorer/testnet/tx/e78eae4d5b49bed32c64c371a8cdb1f106ccffcd989a763654afa32120f55999) |

## Order C: one disputed parcel, refunded

Order number 2. 4 parcels completed. The disputing fan got 20 plus 2.4 locked fees back. Money in 192 = money out 192.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 5 fans) | [eb9c76177a59…](https://stellar.expert/explorer/testnet/tx/eb9c76177a59e9cc3345805586757619a7452b2dce2a68d7ba70f03e653f44f6) |
| 5 fans join, 22.4 each (first of 5 transactions) | [ca9651002729…](https://stellar.expert/explorer/testnet/tx/ca9651002729f55305db5bcc3985165f0e4656cbfdd80f38233c629bdcc39717) |
| Organiser puts 80 into the deposit, which releases the purchase money | [0ce783797fc5…](https://stellar.expert/explorer/testnet/tx/0ce783797fc5e49b61fdb8ec3d55849b7f5699d948295c9f2d18098bf55c7274) |
| Organiser submits tracking for 5 parcels | [cebdcca104bb…](https://stellar.expert/explorer/testnet/tx/cebdcca104bb414f64e069e647565d96153c351a3f0a3bcefdc33de098570a6e) |
| 4 fans confirm their parcels (first of 4 transactions) | [cae8635d4f71…](https://stellar.expert/explorer/testnet/tx/cae8635d4f7121fdeb89821502f8eff4f3b03b772d72efed13a464696e661a1d) |
| Attestor marks the last parcel delivered | [98df336bd63e…](https://stellar.expert/explorer/testnet/tx/98df336bd63ea2bf1d584b39cb31a4c005b3e14856da43e4ecdf2ba2904b45f4) |
| Fan disputes the parcel | [257eb8e8e528…](https://stellar.expert/explorer/testnet/tx/257eb8e8e528cec557cd1ba76366f35b743590a3e3a563df498d6374c1034347) |
| Resolver decides for the fan, refund paid from the deposit | [eec8e55269d5…](https://stellar.expert/explorer/testnet/tx/eec8e55269d50baa46af7d731799ad717eef78c5bd2ebdd412603edf2b81000a) |
| Order closed, deposit returned to its owners | [50d59869a47c…](https://stellar.expert/explorer/testnet/tx/50d59869a47c9fd68c0cc0d620e61d143873ce2dc291f3b5d22ed7f324d00f91) |

## Order D: organiser from order B vanishes after 8 of 40 parcels

Order number 4. Guaranteed refund was 80% at the start and 100% after 8 parcels. Each of the other 32 fans got the full 20 back, plus 2.4 locked fees and 3 unreleased postage. The organiser can never open another order. Money in 1656 = money out 1656.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 40 fans) | [545d14f54393…](https://stellar.expert/explorer/testnet/tx/545d14f54393607813a4925182dc0691def981caea2c1e581b9c1c6dba0a58e7) |
| 40 fans join, 22.4 each (first of 40 transactions) | [1135ca769c8c…](https://stellar.expert/explorer/testnet/tx/1135ca769c8c1c9cd59b486e459e1bd22a93fddc855186d8eaff7bb874e453d9) |
| Organiser puts 640 into the deposit, which releases the purchase money | [5afd3344cfb5…](https://stellar.expert/explorer/testnet/tx/5afd3344cfb54100ce7b505cec65b8259c82b682d3207aa9a3ac17661a5f72de) |
| Organiser requests 3 home postage from 20 fans | [ccec156fd77b…](https://stellar.expert/explorer/testnet/tx/ccec156fd77b1e1b841ff88b7221c5fca5c008664800ba1a36144aa378889baf) |
| Organiser requests 3 home postage from 20 fans | [6d7e5afe7335…](https://stellar.expert/explorer/testnet/tx/6d7e5afe73350376ef523ecd12aa72aba8d70000986bd9bcd9c24758d68e016a) |
| 40 fans pay postage (first of 40 transactions) | [f75036a44d14…](https://stellar.expert/explorer/testnet/tx/f75036a44d145631e109b6f9b7e069640b30bb71bb57394cbae69e212b6954d1) |
| Postage released for 8 parcels | [3345cf4dcfaa…](https://stellar.expert/explorer/testnet/tx/3345cf4dcfaa4f1703dcb5b1d0bf9858a8970481d72d8f54c113be78f498783e) |
| Organiser submits tracking for 8 parcels | [9a09928d4f7a…](https://stellar.expert/explorer/testnet/tx/9a09928d4f7a1bd90729d11519f6cbd0f2da8ac435169c38d8708b14b626368a) |
| 8 fans confirm their parcels (first of 8 transactions) | [deebcaebe711…](https://stellar.expert/explorer/testnet/tx/deebcaebe711d7e848d1892fe3bfe9d874d9ef1d6597c9d18e4c2dfd1b525ddf) |
| A waiting fan declares the default | [8d9b289e6a84…](https://stellar.expert/explorer/testnet/tx/8d9b289e6a84e8b043a9beca87666a69f16130f957fea87ce1e0813127d08af3) |
| Default batch 1 | [f9b454435bdf…](https://stellar.expert/explorer/testnet/tx/f9b454435bdfab2d2c2ce03c548aab003059f6a912be44aaef9b0e871a8464a6) |
| Default batch 2 | [9b79d7830a45…](https://stellar.expert/explorer/testnet/tx/9b79d7830a457f9ceb4d1c957e4e7a6af7f8caab47271e6370c40902dd77a8be) |
| Default batch 3 | [96f211d3e237…](https://stellar.expert/explorer/testnet/tx/96f211d3e237e2381e31cc9c24260a5a84df8d35756210479dc18864ab0c5801) |
| Default batch 4, all fans paid | [7bb256574ec9…](https://stellar.expert/explorer/testnet/tx/7bb256574ec9a3271561d6cc7a0b699840a16bb98ee93ef325241157cc771490) |
| Order closed, deposit returned to its owners | [797a882a092c…](https://stellar.expert/explorer/testnet/tx/797a882a092cedd9190aeb8e534c2d66d2e9c1c6c10de0c2751ab79d41372980) |
