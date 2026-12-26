# Testnet deployment

Written by `npm run demo` on 2026-12-26. Stellar **testnet** only.

**Demo deployment with short time windows.** They were set when the contract was deployed and `get_config` reports `demo_windows: true`. The standard windows are in the README.

| Contract | ID |
|---|---|
| fan-orders | [CD2H4WC3RIPAWEO3NWLIXYJN5XL3BFIRKXRQF6AQBXHXUOM7E6PZDVW3](https://stellar.expert/explorer/testnet/contract/CD2H4WC3RIPAWEO3NWLIXYJN5XL3BFIRKXRQF6AQBXHXUOM7E6PZDVW3) |
| control-account for the attestor | [CAJONOJIDASWGRTKF7CI5JYPZTU23J7GKHIJMTVMYROVC2B3ROG5NOCZ](https://stellar.expert/explorer/testnet/contract/CAJONOJIDASWGRTKF7CI5JYPZTU23J7GKHIJMTVMYROVC2B3ROG5NOCZ) |
| control-account for the resolver | [CC4GA4HCZ6XK7MDTQMYVIACFB5A2HWSMKED4DIWIWRXCOLSAKS2Q5I3O](https://stellar.expert/explorer/testnet/contract/CC4GA4HCZ6XK7MDTQMYVIACFB5A2HWSMKED4DIWIWRXCOLSAKS2Q5I3O) |
| MOCK USDC, a test token with no value | [CCMLPFIW67FFF67S7W2WUK7GL3ICH3H2I5IJAFZS756CJTCNDQGCEJCX](https://stellar.expert/explorer/testnet/contract/CCMLPFIW67FFF67S7W2WUK7GL3ICH3H2I5IJAFZS756CJTCNDQGCEJCX) |

| Deployment step | Transaction |
|---|---|
| Upload fan-orders Wasm (`0bd02de35af91afbb4ffdfc287419cebce0530282cf3e29eaf0bf0e1cddcf9f4`) | [49f76f1c95a8a8e2315c5c51a2619a2f01496b57820e6717f78eb859fcfdc6e7](https://stellar.expert/explorer/testnet/tx/49f76f1c95a8a8e2315c5c51a2619a2f01496b57820e6717f78eb859fcfdc6e7) |
| Deploy fan-orders | [0d7f5652440bc7fc65928f4788e80d82991525cf08917de1d7bf19a0445a8ead](https://stellar.expert/explorer/testnet/tx/0d7f5652440bc7fc65928f4788e80d82991525cf08917de1d7bf19a0445a8ead) |
| Upload control-account Wasm (`27da05c6a7e4b3a0343521e2afc0305665312c9d3a9ff07aa1fafa95d25eeca5`) | [7d074a6cbaf0a798cbbe1293f17dc4ac7a1da0e874e96a8af0ba839984365d05](https://stellar.expert/explorer/testnet/tx/7d074a6cbaf0a798cbbe1293f17dc4ac7a1da0e874e96a8af0ba839984365d05) |
| Deploy attestor control-account | [915bf556b99900f8c5b373ef73d10b3d22321bb5607303069b00b8b595769cb7](https://stellar.expert/explorer/testnet/tx/915bf556b99900f8c5b373ef73d10b3d22321bb5607303069b00b8b595769cb7) |
| Deploy resolver control-account | [33d4f61b5931735dbb2c424f0486bd27af4497182bf01c2c4032d700340dd1c0](https://stellar.expert/explorer/testnet/tx/33d4f61b5931735dbb2c424f0486bd27af4497182bf01c2c4032d700340dd1c0) |
| Deploy mock USDC | [794e13d0a862c2c016ba9b5438422e4a20b3f99f9dd2b47051b495cd40544d8f](https://stellar.expert/explorer/testnet/tx/794e13d0a862c2c016ba9b5438422e4a20b3f99f9dd2b47051b495cd40544d8f) |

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
| Organiser opens the order (minimum 10 fans): K-pop album 18 + 2 group shipping | [e70861358185…](https://stellar.expert/explorer/testnet/tx/e70861358185e213065481dc535ab0c6b1946ee201fd06c9c4b63226e78d7a3e) |
| 3 fans join, 22.4 each (first of 3 transactions) | [890688115853…](https://stellar.expert/explorer/testnet/tx/8906881158535a377856282690a4083d6031ac6a231f42e60b67d7671d2228f4) |
| A fan triggers the refunds for everyone | [5e5545ebe809…](https://stellar.expert/explorer/testnet/tx/5e5545ebe809b23f7bcf1d22c5b4f7dfde007fe271b02454b16a94c53d8e281e) |

## Order B: successful, 20 fans and one backer

Order number 3. All 20 parcels completed. The backer got the 100 deposit back plus 6. The organiser's next cap is 800. Money in 908 = money out 908.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 20 fans): K-pop album 18 + 2 group shipping | [b24dcf9541a4…](https://stellar.expert/explorer/testnet/tx/b24dcf9541a4d1489374cc2c31635a870fb42fda6fbfea230d7710720c50f981) |
| 20 fans join, 22.4 each (first of 20 transactions) | [7e1bae31196d…](https://stellar.expert/explorer/testnet/tx/7e1bae31196d906cc498f27688f2fbb860579f8149d700536eb61583e42c8cf2) |
| Backer puts 100 into the deposit | [50833edc37d2…](https://stellar.expert/explorer/testnet/tx/50833edc37d2350bf5efb3871c5f8a600e1d7674cf925cddbd065771083d4949) |
| Organiser puts 300 into the deposit, which releases the purchase money | [28592541f3da…](https://stellar.expert/explorer/testnet/tx/28592541f3da3af957e49c2fcef0262efca35039964b82b97c178dbc4d1c0d11) |
| Receipt hash recorded | [696b1ce11981…](https://stellar.expert/explorer/testnet/tx/696b1ce1198188d0a54de73768217ba1b35bac8716a6107aa4d10fef3b5015ba) |
| Box photo hash recorded | [1519127a7deb…](https://stellar.expert/explorer/testnet/tx/1519127a7deb85ba8ecc7513eb846ca3eef464687abf7028247cc679d4575e2d) |
| Attestor confirms the box | [40ab28493cfd…](https://stellar.expert/explorer/testnet/tx/40ab28493cfddaa7c88086689141bd9019ffb3947f8535ed9495ed14f0ff80d8) |
| Organiser requests 3 home postage from 20 fans | [15ad148adf37…](https://stellar.expert/explorer/testnet/tx/15ad148adf371b3ecf038976422f55c93049d71b67cf879dacb95a77bffd71b0) |
| 20 fans pay postage (first of 20 transactions) | [793fba510fb2…](https://stellar.expert/explorer/testnet/tx/793fba510fb253e3285f296f8ba2d46d5a88733125129d04a73ba27cf29a90f7) |
| Postage released for 10 parcels | [edfb3deda84c…](https://stellar.expert/explorer/testnet/tx/edfb3deda84c4179006570df7a1899549cbd7d4c68541c871e1deb2b9bcd91bc) |
| Organiser submits tracking for 10 parcels | [6b8ed065847f…](https://stellar.expert/explorer/testnet/tx/6b8ed065847ffde1ba3b56ff350e58deeb5a8e038650e035f30103c092ef1d8a) |
| Postage released for 10 parcels | [0919360f8325…](https://stellar.expert/explorer/testnet/tx/0919360f83251244299ce28fb98a643f9d8293dcb48e4923fd49407ac3652907) |
| Organiser submits tracking for 10 parcels | [02ce3a281fb1…](https://stellar.expert/explorer/testnet/tx/02ce3a281fb1712245a6c7fc474acd9a2ce7680ab854b2c206e93d9381f3c3ac) |
| 20 fans confirm their parcels (first of 20 transactions) | [b136dc2f12ed…](https://stellar.expert/explorer/testnet/tx/b136dc2f12eda5ad8da05c74f08700a94c0663e04648b6e51c09a339f1288b2b) |
| Order closed, deposit returned to its owners | [d0e327613a75…](https://stellar.expert/explorer/testnet/tx/d0e327613a758c1010ec5ac125faa67ce0a022e8e1dc5ff3b19d269cd1bf0a60) |

## Order C: one disputed parcel, refunded

Order number 2. 4 parcels completed. The disputing fan got 20 plus 2.4 locked fees back. Money in 212 = money out 212.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 5 fans): K-pop album 18 + 2 group shipping | [bd6c89bcfb76…](https://stellar.expert/explorer/testnet/tx/bd6c89bcfb7661b6c6bde1e311ddee1fb4427865c576524b6f9cfee156a1ff7c) |
| 5 fans join, 22.4 each (first of 5 transactions) | [a7b2887bcdb8…](https://stellar.expert/explorer/testnet/tx/a7b2887bcdb87d75fce06201ba1b657af8e1f52842531d768640f1328bd01df8) |
| Organiser puts 100 into the deposit, which releases the purchase money | [8b5e2da63c11…](https://stellar.expert/explorer/testnet/tx/8b5e2da63c1188231d3da5aaf08fb1aff7fbbca7a5b221246bd65c8735b7008b) |
| Organiser submits tracking for 5 parcels | [8cff00f485a1…](https://stellar.expert/explorer/testnet/tx/8cff00f485a1b59dcf8bfd6600db572a74d76d1bee2b82f29cf5303d5491c1a1) |
| 4 fans confirm their parcels (first of 4 transactions) | [261d85d150b6…](https://stellar.expert/explorer/testnet/tx/261d85d150b6a6653c301391e9c46e2b84eac0d78a4493c24bd049b85d6e0887) |
| Attestor marks the last parcel delivered | [42b3dc58e6a0…](https://stellar.expert/explorer/testnet/tx/42b3dc58e6a0380e10822c4e44c20e943b5e1abd8a220439a1da36cb576289ea) |
| Fan disputes the parcel | [08f3ca982149…](https://stellar.expert/explorer/testnet/tx/08f3ca9821494112421e84a2d096809e32628c635f48c124c5c2f2fa5115b577) |
| Resolver decides for the fan, refund paid from the deposit | [9895f22bf5fa…](https://stellar.expert/explorer/testnet/tx/9895f22bf5fad6bf7081dcb4f5ab890a804245c5b1181457c7549e42937e7225) |
| Order closed, deposit returned to its owners | [afe8748612c0…](https://stellar.expert/explorer/testnet/tx/afe8748612c046de1d3cf2763ab6a774a27668791cdc3d860fdf861171cb0f08) |

## Key replacement: attestor's active key

The recovery key replaced the active key. The old key was refused and the new key was accepted. The new key also confirmed the box in order D.

| Step | Transaction |
|---|---|
| Recovery key replaces the active key | [fece3a85f04e…](https://stellar.expert/explorer/testnet/tx/fece3a85f04e7b8b7141be0d099fb6d074ee421483adbc37954a185fcba99bb5) |
| Old key signs an ID flag: refused, the transaction failed | [5b9cedbac4f4…](https://stellar.expert/explorer/testnet/tx/5b9cedbac4f444506f66bcfb869cf0971a30359cf6ca13b5febec3b56114f17a) |
| New key signs the same ID flag: accepted | [7faea3574e9c…](https://stellar.expert/explorer/testnet/tx/7faea3574e9cb3d79b48d75ba9bd7154638fc9e7b20f4e10b6a963eac3b079cb) |

## Order D: organiser from order B vanishes after 8 of 40 parcels, with one backer

Order number 4. 20 fans bought the K-pop album and 20 the sealed Japanese card box, 20 per fan either way. The deposit was 800, 200 of it from a backer, so the guaranteed refund was 100% from the start. Each of the other 32 fans got the full 20 back, plus 2.4 locked fees and 3 unreleased postage. The backer got 162.4 of the 200 back and lost 37.6. The organiser got nothing back from a deposit of 600 and can never open another order. Money in 1816 = money out 1816.

| Step | Transaction |
|---|---|
| Organiser opens the order (minimum 40 fans): K-pop album 18 + 2 group shipping, sealed Japanese card box 17 + 3 group shipping | [1c8b1c513820…](https://stellar.expert/explorer/testnet/tx/1c8b1c51382006707eaaeca313d32e2ccb9b35ba7c8013ae8be614faa9b8f2f4) |
| 40 fans join, 22.4 each (first of 40 transactions) | [03d27a9fdd61…](https://stellar.expert/explorer/testnet/tx/03d27a9fdd61dbfc67c8e6b9f3b3e8b5d803ed1a8b74937295b935edebf17eeb) |
| Backer puts 200 into the deposit | [a2ada8e7e53d…](https://stellar.expert/explorer/testnet/tx/a2ada8e7e53daa72dd398a8d792def37010306b7b48ec1e36cab6a6534cf5ece) |
| Organiser puts 600 into the deposit, which releases the purchase money | [d8d2d795622b…](https://stellar.expert/explorer/testnet/tx/d8d2d795622b20f40ec2fb9b3194eff24b5d076e5c2d557723eab9273d3d253c) |
| Box photo hash recorded | [075d9627bc89…](https://stellar.expert/explorer/testnet/tx/075d9627bc89f794e9109ff2767ff2de709c5e8cbacc42826f6099017823e35f) |
| Attestor confirms the box | [a8b73e619762…](https://stellar.expert/explorer/testnet/tx/a8b73e61976261bb91505f1ed834c10d4ee1381df343c5a42f7043e67a6759b3) |
| Organiser requests 3 home postage from 20 fans | [9a5fcaad2ae6…](https://stellar.expert/explorer/testnet/tx/9a5fcaad2ae6ba77c9a39355031638d28b8998fba029e21be733b202b1cbe991) |
| Organiser requests 3 home postage from 20 fans | [545cc9b199e1…](https://stellar.expert/explorer/testnet/tx/545cc9b199e1a15f8e1b770141da0a1e8e723fdfb95dae11de2d15206149c5ec) |
| 40 fans pay postage (first of 40 transactions) | [9d5adf50cc36…](https://stellar.expert/explorer/testnet/tx/9d5adf50cc362a4d0aba5e74f9550eaea1cbf3284793135ed11d8b143747ca91) |
| Postage released for 8 parcels | [da750cedd071…](https://stellar.expert/explorer/testnet/tx/da750cedd0712ca827c2ba043c7f48d8f08924b3428d0df2de1ad0ea4f4dd02e) |
| Organiser submits tracking for 8 parcels | [14f923a9b027…](https://stellar.expert/explorer/testnet/tx/14f923a9b0278fdf7d158cec667a33374774cb09acfbd2df14e274dc999efc75) |
| 8 fans confirm their parcels (first of 8 transactions) | [2aa08e02e013…](https://stellar.expert/explorer/testnet/tx/2aa08e02e0132e623f01542778d821900d8a028a55b02fd46d631061916e7d09) |
| A waiting fan declares the default | [d484855e99a1…](https://stellar.expert/explorer/testnet/tx/d484855e99a197f045de1018131436b64a35acb8bdb5823bc627965d899f1862) |
| Default batch 1 | [e5c58cafdd00…](https://stellar.expert/explorer/testnet/tx/e5c58cafdd004e7109c43fbe9aba9d309876fdb3c1f6955604c376dc14a2a059) |
| Default batch 2 | [29615f5efc6a…](https://stellar.expert/explorer/testnet/tx/29615f5efc6ababde8bb51f2858bd8f1b2be81e41abc220d36ea2ff98c5caa5c) |
| Default batch 3 | [ed20c6b3d8d2…](https://stellar.expert/explorer/testnet/tx/ed20c6b3d8d2139756bec69032a4975b3786d8233813b8cd7ec1271e235fc3eb) |
| Default batch 4, all fans paid | [46806a611a76…](https://stellar.expert/explorer/testnet/tx/46806a611a76272bfb5a5b4141a53aed0fb98fbafb970c7b1a73a15a7db67056) |
| Order closed, deposit returned to its owners | [89723e047985…](https://stellar.expert/explorer/testnet/tx/89723e047985b17c904928b95cfe2867bc0e5b486f6b8c12c87c5be50a113a9e) |
