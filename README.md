# SaturnSplit

Cross-border invoicing and auto-reconciliation on **Stellar Testnet**. A freelancer issues an invoice in XLM or Testnet USDC, the client pays once, and a single atomic transaction splits the funds to every recipient. The invoice payload is hashed and stamped on-chain as `MEMO_HASH`, so anyone can later prove the receipt was not edited.

Built for **Stellar Hacks: Full Orbit**. This app uses Classic Stellar only. Soroban is not required.

## The problem

A freelancer in one country invoices a client in another. The payment often needs to split immediately: freelancer, subcontractor, tax reserve. Doing that with separate transfers is slow, easy to get wrong, and hard to audit. SaturnSplit makes the split one ledger transaction and makes the invoice itself tamper-evident.

## Stellar primitives

| Primitive | How SaturnSplit uses it |
| --- | --- |
| Classic payments | One `payment` operation per split recipient |
| Multi-operation transactions | All split payments settle together or not at all |
| `Memo.hash` | 32-byte SHA-256 of the canonical invoice JSON |
| Horizon Testnet | Build, submit, watch, and verify against `https://horizon-testnet.stellar.org` |
| Trustlines | Required before an account can hold Testnet USDC |
| Friendbot | Funds demo accounts with Testnet XLM |

Network passphrase: `Test SDF Network ; September 2015`.

Testnet USDC issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`.

## Architecture

- **Frontend:** React + Vite + TypeScript. Dashboard, create, pay, receipt, and public verify pages.
- **Backend:** Node.js + TypeScript + Hono. Builds unsigned payment XDR, stores invoices, and reconciles Horizon.
- **Persistence:** Postgres when `DATABASE_URL` is set (published hosting). Local development uses PGlite, a Postgres-compatible store, because a SQLite file would not survive a published restart.
- **Shared core:** canonical JSON, SHA-256, 7-decimal split allocation, XDR construction, and Horizon verification live in `shared/` so the UI, API, and tests use the same rules.

Zero custody: SaturnSplit never holds payer or recipient secret keys. Demo recipient secrets are discarded after Friendbot funding. The judge demo wallet is generated in the browser.

## User flows

1. **Create** (`/create`): client, line items, XLM or USDC, split percents that must sum to 100%. The app allocates exact 7-decimal amounts and shows the `MEMO_HASH`.
2. **Pay** (`/pay/:id`): review the split and hash, then pay with Varial/Freighter or the 1-click Testnet demo wallet.
3. **Reconcile:** the backend watches Horizon for the invoice `MEMO_HASH` and checks that every split landed. Status becomes `PAID` and a receipt JSON is available.
4. **Verify** (`/verify`): paste a Testnet tx hash and receipt JSON. The page fetches the live transaction and flags `TAMPERED / MISMATCH` if the receipt no longer matches the chain.

`Load sample invoice` creates three real Friendbot-funded Testnet accounts so the flow can be tried without preparing wallets first.

## Local setup

```bash
npm install
npm test
npm run dev
```

- UI: [http://127.0.0.1:5173](http://127.0.0.1:5173)
- API: [http://127.0.0.1:8787](http://127.0.0.1:8787)

Production-style local run:

```bash
npm run build
npm start
```

Then open [http://127.0.0.1:4173](http://127.0.0.1:4173).

End-to-end Testnet check, with the API already running:

```bash
npm run e2e:testnet
```

## Testnet demo notes

- Friendbot funds **XLM only**. The default sample invoice uses XLM so a judge can finish in under a minute.
- USDC invoices need a trustline on the payer and every recipient. The demo wallet opens a trustline and buys Testnet USDC on the Testnet DEX with Friendbot XLM. That swap depends on live Testnet liquidity.
- Circle's USDC faucet remains available if the DEX path fails: [https://faucet.circle.com](https://faucet.circle.com).
- Browser wallet payment needs Varial or Freighter installed and set to Testnet. The demo wallet path does not.
- Transaction hashes are always real Testnet hashes. Nothing in the payment or verify path is mocked.
- This is Testnet software. Do not send mainnet funds.

## Tests

`npm test` covers:

- canonical invoice SHA-256 hashing
- exact 7-decimal split allocation with no rounding drift
- atomic multi-op XDR construction with `Memo.hash`
- tamper detection after a 1-cent or 1-character edit
