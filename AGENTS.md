# AGENTS.md

Contract demo:

```bash
npm run demo
```

It builds what is missing, deploys to Stellar testnet and runs the four demo orders and the key replacement. It needs Rust, Node.js 22.12 or newer and the Stellar CLI 30 or newer. The new contract IDs and transactions are written to DEPLOYMENTS.md, which replaces the previous version.

Website, in `web/`:

```bash
npm run dev:web
npm run deploy:site
npm run seed:site
```

- `dev:web` runs the site on http://localhost:3000. It needs `web/.env.local` with the variables listed in `web/.env.example`.
- `deploy:site` deploys a new set of site contracts to testnet and writes their addresses to `web/src/config/testnet.json`.
- `seed:site` creates the database tables, the test accounts and the starting orders. It takes about 25 minutes. Running it again makes a new set and hides the old one. With `-- --hold` the new set stays hidden until `npm run seed:site -- publish`.
- `deploy:site -- --keep` replaces only the order and exchange contracts. Test currencies, balances and keys stay.

Never commit `web/.env.local` or `_private/`. They hold the test keys.
