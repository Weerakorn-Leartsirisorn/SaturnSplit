<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/assets/saturnsplit-wordmark-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="public/assets/saturnsplit-wordmark.svg" />
  <img alt="SaturnSplit" src="public/assets/saturnsplit-wordmark.svg" width="280" />
</picture>

### Atomic Cross-Border Invoice Splitting & Cryptographic Receipt Verification on Stellar

[![Stellar Testnet](https://img.shields.io/badge/Stellar-Testnet-7B61FF?style=flat-square&logo=stellar&logoColor=white)](https://stellar.expert/explorer/testnet)
[![Hackathon](https://img.shields.io/badge/Stellar%20Hacks-Full%20Orbit-0F172A?style=flat-square)](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail)
[![Unit Tests](https://img.shields.io/badge/Vitest-7%2F7%20Passing-16A34A?style=flat-square)](#testing)
[![Zero Custody](https://img.shields.io/badge/Custody-Zero%20Server%20Keys-D97706?style=flat-square)](#architecture)

**One invoice. One click. One atomic Stellar transaction.**  
Split cross-border **USDC** or **XLM** payouts simultaneously across freelancers, subcontractors, and tax reserves — with a deterministic SHA-256 `MEMO_HASH` stamped on-chain for instant, tamper-proof auditing.

[Live Demo (once published)](https://saturnsplit-9f20.apps.grok.bot) · [Judge 3-Minute Walkthrough](#quick-judge-testnet-walkthrough-3-minutes) · [On-Chain Testnet Proofs](#verifiable-testnet-proofs) · [API Reference](#api-endpoints)

</div>

---

## Why SaturnSplit?

Cross-border freelance studios and contractor collectives face two persistent bottlenecks every time a client pays an invoice:

1. **Manual, multi-hop payout splitting:** A single incoming payment often belongs to multiple parties (e.g., **70% Freelancer / 20% Subcontractor / 10% Tax Reserve**). Splitting via bank wires or sequential transfers introduces FX spreads, 3–5 day delays, rounding errors, and partial-failure risk.
2. **Mutable, unverified receipts:** PDF invoices and spreadsheet records can be quietly edited after payment, making tax compliance, accounting reconciliation, and client disputes painful to audit.

**SaturnSplit** solves both natively on **Stellar**:
- **Atomic multi-operation settlement:** Every split recipient receives their exact 7-decimal stroop allocation in a **single Stellar transaction**. All splits settle together in ~5 seconds for a fraction of a cent (`BASE_FEE × N` operations, e.g. `0.00003 XLM` for a 3-way split), or the transaction fails atomically with zero partial payouts.
- **Immutable `MEMO_HASH` receipt proof:** Before payment, the canonical invoice JSON (sorted keys, exact 7-decimal amounts) is hashed with SHA-256 and attached as a native 32-byte `Memo.hash`. Anyone can later paste the transaction hash and receipt JSON into `/verify` to prove against live Horizon Testnet that **not a single cent or character was altered**.

---

## Why Native Classic Stellar Instead of a Smart Contract?

SaturnSplit is intentionally built on **Classic Stellar native primitives** (which fully qualify for **Stellar Hacks: Full Orbit**) rather than deploying a custom Soroban splitter contract:

| Dimension | Custom Smart Contract Splitter | SaturnSplit (Native Stellar Multi-Op + `MEMO_HASH`) |
| --- | --- | --- |
| **Atomicity** | Requires contract logic & reentrancy/state guards | **Protocol-enforced** via native multi-operation transaction |
| **Attack Surface** | Contract bugs, upgrade keys, escrow drain risk | **Zero smart-contract code**, zero pooled funds, zero custody |
| **Fees & Finality** | Contract invocation resource fees + rent | **~`0.00003 XLM`** for a 3-way split, **~5s** ledger finality |
| **Receipt Integrity** | Requires emitting/indexing custom contract events | **Native 32-byte `Memo.hash`** queryable on any Horizon node |
| **Verification** | Needs ABI/indexer to decode custom events | **Stateless** SHA-256 + Horizon lookup in any browser |

### Stellar Primitives Used

| Primitive | How SaturnSplit Uses It |
| --- | --- |
| **Multi-Operation Atomic Transactions** | One `Operation.payment` per split recipient (up to `MAX_SPLITS = 8`) bundled into a single `TransactionBuilder` envelope (`shared/tx.ts`). |
| **`Memo.hash` (32-byte SHA-256)** | SHA-256 digest of deterministic, recursively key-sorted canonical invoice JSON (`shared/canonical.ts`). |
| **Exact 7-Decimal Stroop Math** | `BigInt` stroop (`10_000_000n` stroops/unit) largest-remainder allocation guarantees zero rounding drift (`shared/amounts.ts`, `shared/splits.ts`). |
| **Trustlines & Testnet DEX Swap** | Checks/opens Testnet USDC trustlines (`Operation.changeTrust`) and lets the 1-click Judge Demo wallet swap Friendbot XLM to Testnet USDC via `Operation.pathPaymentStrictReceive` (`src/wallet.ts`). |
| **Horizon Testnet Reconciliation & Verification** | Watches `https://horizon-testnet.stellar.org` every 8s + on-demand to verify `tx.successful`, `memo_type === "hash"`, exact `MEMO_HASH`, and every split operation (`server/reconcile.ts`, `shared/verify.ts`). |
| **Wallets & Friendbot** | Supports **Freighter** (`@stellar/freighter-api`) and **Varial** (`@stellar/varial-sdk`), plus a zero-setup browser-side Friendbot Judge Demo wallet. |

- **Network Passphrase:** `Test SDF Network ; September 2015`
- **Horizon Endpoint:** `https://horizon-testnet.stellar.org`
- **Testnet USDC Issuer:** `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`

---

## Architecture & Payment Flow

```mermaid
sequenceDiagram
    autonumber
    actor Freelancer
    actor Client as Client / Judge
    participant UI as React + Vite UI
    participant API as Hono API + Postgres/PGlite
    participant Wallet as Freighter / Varial / Demo Keypair
    participant Horizon as Stellar Horizon Testnet

    Freelancer->>UI: Create Invoice (Line Items + 70/20/10 Splits)
    UI->>API: POST /api/invoices
    API->>API: Allocate exact 7-decimal stroops & SHA-256 canonical JSON
    API-->>UI: Invoice ID + MEMO_HASH + Shareable /pay/:id link

    Client->>UI: Open /pay/:id & click Pay (or 1-Click Judge Demo)
    UI->>API: POST /api/invoices/:id/prepare-payment { payer }
    API->>Horizon: Verify payer & recipient accounts / USDC trustlines + sequence
    API-->>UI: Unsigned Multi-Op XDR (N payment ops + Memo.hash)
    UI->>Wallet: Sign XDR locally (zero server custody)
    Wallet-->>UI: Signed XDR
    UI->>Horizon: Submit atomic transaction (~5s finality)
    Horizon-->>UI: Confirmed txHash + Ledger #

    UI->>API: POST /api/invoices/:id/reconcile { txHash }
    API->>Horizon: Verify tx.successful, MEMO_HASH & all N split payments
    API-->>UI: Invoice marked PAID + Verifiable Receipt JSON

    Client->>UI: Open /verify?tx=<txHash>
    UI->>Horizon: Fetch live tx + operations, recompute SHA-256(receipt)
    Horizon-->>UI: VERIFIED ON STELLAR (or TAMPERED / HASH MISMATCH on 1¢ edit)
```

> **Zero Custody:** SaturnSplit never stores or transmits payer or recipient secret keys. Demo recipient keys generated via `/api/demo/wallets` are discarded immediately after Friendbot funding (and USDC trustline setup when requested). The Judge Demo payer keypair is generated ephemerally in the browser's `sessionStorage`.

---

## Quick Judge Testnet Walkthrough (3 Minutes)

No browser wallet extension or pre-funded Testnet account is required to test the full live flow:

1. **Create a 70/20/10 Split Invoice (`/create`):**
   - Open the app ([Live Demo](https://saturnsplit-9f20.apps.grok.bot) once published, or `http://127.0.0.1:5173` locally) and click **Create Invoice**.
   - Provision three real Friendbot-funded Testnet recipient wallets (`Freelancer 70%`, `Subcontractor 20%`, `Tax Reserve 10%`) directly from the form (choose **XLM** for fastest ~15s Friendbot-only setup, or **USDC** for full trustline + DEX swap demo).
   - Observe the live **SHA-256 `MEMO_HASH`** and exact 7-decimal split breakdown, then click **Create & Generate Pay Link →**.
2. **Pay Atomically on Stellar Testnet (`/pay/:id`):**
   - Open the generated payment link and click **⚡ 1-Click Judge Demo (Friendbot Wallet)** (or **Pay with Freighter / Varial Wallet** if you have either extension on Testnet).
   - SaturnSplit funds an ephemeral Testnet keypair via Friendbot, builds the unsigned 3-operation XDR with `Memo.hash`, signs locally in the browser, and submits directly to Horizon Testnet.
3. **Auto-Reconcile & Inspect Receipt (`/receipt/:id`):**
   - Within ~5 seconds, the invoice automatically reconciles to **`PAID`** with the real Testnet transaction hash, ledger number, and downloadable canonical receipt JSON.
   - Click the transaction hash link to inspect all 3 atomic payment operations + `MEMO_HASH` live on **Stellar Expert**.
4. **Verify & Run the 1-Cent Tamper Test (`/verify`):**
   - Click **Verify on Horizon** to open `/verify?tx=<txHash>`. You'll see **`VERIFIED ON STELLAR`** with matching `On-chain MEMO_HASH (Horizon)` and `Computed Receipt SHA-256`.
   - Click **`Edit 1¢ to test tamper detection`** — the receipt total increments by `+0.01`, the recomputed SHA-256 immediately diverges, and the banner flips to **`TAMPERED / HASH MISMATCH`**.
   - Click **`Reset Original Receipt`** to restore the original JSON and watch verification return immediately to **`VERIFIED ON STELLAR`**.

---

## Verifiable Testnet Proofs

Every transaction in SaturnSplit is executed against live **Stellar Testnet** — nothing in the payment, reconciliation, or verification pipeline is mocked.

| Run | Asset & Split | Ledger | Transaction Hash | Stellar Expert |
| --- | --- | --- | --- | --- |
| **Run #1** | Atomic 70/20/10 XLM split | Live Testnet | `7b85a996b654b764da8218a55cad0e979d97d0d763215dfcb4634473decdce07` | [View Tx ↗](https://stellar.expert/explorer/testnet/tx/7b85a996b654b764da8218a55cad0e979d97d0d763215dfcb4634473decdce07) |
| **Run #2** | USDC Judge-Demo atomic split | `6402355` | `cf84bcfc2d6c9e3ed57a4b370a6cd062d8a4672afcbfd7a5b49b557cc6effaca` | [View Tx ↗](https://stellar.expert/explorer/testnet/tx/cf84bcfc2d6c9e3ed57a4b370a6cd062d8a4672afcbfd7a5b49b557cc6effaca) |

---

## Local Setup

### Prerequisites
- **Node.js 20+** and **npm**
- No external database required for local development — SaturnSplit automatically boots an embedded Postgres-compatible **PGlite** instance (`.pglite`) and runs `migrations/001_create_invoices.sql`.

### 1. Install & Run in Development

```bash
git clone https://github.com/Weerakorn-Leartsirisorn/SaturnSplit.git
cd SaturnSplit
npm install
npm run dev
```

- **Frontend (Vite):** `http://127.0.0.1:5173` (proxies `/api` to `http://127.0.0.1:8787`)
- **Backend (Hono API + Horizon Watcher):** `http://127.0.0.1:8787`

### 2. Production Build & Serve

```bash
npm run build
npm start
```

When `NODE_ENV=production` is set (or `PORT` is configured), the server serves the built `dist/` SPA and API on `http://127.0.0.1:4173` (default dev `PORT` is `8787`).

---

## Scripts

All scripts defined in `package.json`:

| Command | Description |
| --- | --- |
| `npm run dev` | Runs `dev:api` (`tsx watch server/index.ts`) and `dev:web` (`vite`) concurrently. |
| `npm run dev:api` | Starts the Hono API server + 8s Horizon reconciliation watcher on `127.0.0.1:8787`. |
| `npm run dev:web` | Starts the Vite dev server on `127.0.0.1:5173`. |
| `npm run build` | Type-checks frontend (`tsconfig.app.json`) and server (`tsconfig.server.json`), builds `dist/` with Vite, and runs `node scripts/migrate.mjs`. |
| `npm start` | Starts the Node/Hono server (`tsx server/index.ts`). |
| `npm test` | Runs the Vitest unit test suite (`vitest run`). |
| `npm run test:watch` | Runs Vitest in interactive watch mode. |
| `npm run e2e:testnet` | Runs `scripts/e2e-testnet.ts` against a running API server to execute a real Friendbot + Horizon Testnet atomic split, reconciliation, verification, and 1¢ tamper check. |

---

## Environment Variables

SaturnSplit requires **zero environment variables** for local development. For production hosting or custom E2E targets, the codebase reads:

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Prod only | *(empty -> PGlite `.pglite`)* | PostgreSQL connection string for production persistence (`server/db.ts`, `scripts/migrate.mjs`). |
| `DATABASE_URL_UNPOOLED` | Optional | Falls back to `DATABASE_URL` | Direct (non-pooled) Postgres URL used by `scripts/migrate.mjs` for transactional migrations with advisory locks. |
| `PORT` | Optional | `4173` (`NODE_ENV=production`) / `8787` (dev) | HTTP port for `server/index.ts`. |
| `NODE_ENV` | Optional | — | Controls default port (`4173` in production) and PGlite storage mode. |
| `CURSOR_APP_ID` | Managed host | — | Set automatically in published hosting; enforces `DATABASE_URL` presence at runtime (`server/db.ts`). |
| `INVOICESYNC_URL` | Optional | `http://127.0.0.1:8787` | Base API URL targeted by `npm run e2e:testnet` (`scripts/e2e-testnet.ts`). |

---

## API Endpoints

Defined in `server/app.ts`:

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check returning `{ ok: true, network: "testnet", horizon }`. |
| `GET` | `/api/invoices` | Triggers pending Horizon reconciliation and returns all invoices. |
| `POST` | `/api/invoices` | Validates inputs, allocates 7-decimal splits, computes SHA-256 `MEMO_HASH`, and stores a `PENDING` invoice. *(Rate-limited: 30 / 10 min)* |
| `GET` | `/api/invoices/:id` | Returns a single invoice (reconciles against Horizon if still `PENDING`). |
| `POST` | `/api/invoices/:id/prepare-payment` | Verifies payer/recipient accounts and USDC trustlines on Horizon, loads sequence number, and returns an unsigned atomic multi-op XDR with `Memo.hash`. |
| `POST` | `/api/invoices/:id/reconcile` | Verifies a submitted `txHash` against Horizon (`tx.successful`, `MEMO_HASH`, and every split op) and marks the invoice `PAID`. |
| `GET` | `/api/invoices/:id/receipt` | Returns the canonical verifiable receipt JSON for a `PAID` invoice. |
| `POST` | `/api/verify` | Statelessly verifies `{ txHash, receipt }` against live Horizon Testnet (`VERIFIED`, `TAMPERED`, `MISMATCH`, `NOT_FOUND`, `INVALID`). |
| `POST` | `/api/demo/wallets` | Creates and Friendbot-funds 3 Testnet recipient accounts (`freelancer`, `subcontractor`, `taxReserve`), opens USDC trustlines if `asset: "USDC"`, and discards secret keys. *(Rate-limited: 8 / 10 min)* |

---

## Testing

### Unit Tests (7/7 Passing)

```bash
npm test
```

| Test File | Coverage |
| --- | --- |
| `tests/canonical.test.ts` | Deterministic canonical JSON key-sorting, stable 64-hex SHA-256 `MEMO_HASH`, and hash divergence on a 1¢ change. |
| `tests/splits.test.ts` | Exact 7-decimal stroop allocation for `70/20/10`, zero rounding drift on non-divisible totals (`1.0000001` across `33.3333 / 33.3333 / 33.3334`), and rejection of percentages ≠ 100%. |
| `tests/xdr.test.ts` | Atomic multi-op Testnet XDR construction with 3 `payment` operations and matching 32-byte `Memo.hash`. |
| `tests/tamper.test.ts` | Tamper detection flagging both a 1¢ total edit and a 1-character client name edit. |

### Live Testnet E2E Check

With the API server running (`npm run dev:api` or `npm start`):

```bash
npm run e2e:testnet
```

Provisions 3 real Friendbot recipient accounts, creates a 70/20/10 invoice, funds a real Testnet payer, signs & submits the atomic 3-op transaction to Horizon Testnet, reconciles to `PAID`, verifies `VERIFIED`, and confirms that editing the total by `+0.01` returns `TAMPERED`.

---

## Project Structure

```text
SaturnSplit/
├── api/                         # Serverless entrypoints (Vercel / Hono adapter)
│   ├── index.ts
│   └── [...path].ts
├── migrations/
│   └── 001_create_invoices.sql  # Postgres / PGlite schema & indexes
├── public/assets/               # SaturnSplit SVG wordmarks, marks & favicon (light/dark)
├── scripts/
│   ├── e2e-testnet.ts           # Live end-to-end Stellar Testnet verification script
│   └── migrate.mjs              # Transactional SQL runner with pg_advisory_lock
├── server/
│   ├── app.ts                   # Hono REST API routes
│   ├── db.ts                    # Dual-mode Postgres (prod) / PGlite (local) adapter
│   ├── index.ts                 # Node server + static SPA serving + watcher bootstrap
│   ├── invoices.ts              # Invoice persistence queries
│   ├── rate-limit.ts            # In-memory sliding-window rate limiter
│   ├── reconcile.ts             # Horizon transaction matcher & 8s background watcher
│   └── stellar.ts               # Friendbot funding, trustline checks, sequence loader
├── shared/                      # Isomorphic core shared by UI, API, tests & E2E
│   ├── amounts.ts               # Exact 7-decimal BigInt stroop math
│   ├── canonical.ts             # Deterministic sorted-key JSON & SHA-256 helpers
│   ├── constants.ts             # Testnet Horizon, Friendbot, USDC issuer, limits
│   ├── horizon.ts               # Horizon tx/op/account fetchers & memo decoder
│   ├── splits.ts                # Largest-remainder split allocation (zero drift)
│   ├── tx.ts                    # Atomic multi-op TransactionBuilder + Memo.hash
│   ├── types.ts                 # Shared TypeScript interfaces
│   ├── validate.ts              # Invoice & Stellar G-address validation
│   └── verify.ts                # Live Horizon receipt & tamper verification engine
├── src/                         # React 19 + Vite 8 frontend
│   ├── pages/                   # Dashboard, CreateInvoice, PayInvoice, Receipt, Verify
│   ├── components/              # Navbar, SplitBar, MemoHashBadge, JsonEditor, QrCode, WalletPayActions, etc.
│   ├── api.ts                   # Typed API client
│   └── wallet.ts                # Freighter, Varial & browser Friendbot Demo wallet + USDC DEX swap
└── tests/                       # Vitest unit suite (canonical, splits, xdr, tamper)
```

---

## Testnet Notes & Safety

- **Testnet Only:** Built for `Test SDF Network ; September 2015`. Do not send mainnet funds.
- **USDC Testnet Liquidity:** Friendbot funds XLM natively. For USDC demo invoices, the Judge Demo wallet automatically opens a Testnet USDC trustline and executes a `pathPaymentStrictReceive` swap on the Stellar Testnet DEX. If Testnet DEX liquidity is temporarily thin, [Circle's Testnet USDC Faucet](https://faucet.circle.com) can also fund any Testnet address.
