# Seed Farm World Chain

A new, independent farming mini-app inspired by the gameplay loop described by the project owner. This repository is an original implementation; it does not contain SEED Farm proprietary code or assets.

## Product model

- **Currency 1 (provisional label)**: buy seeds and stake to produce Currency 2.
- **Currency 2 (provisional label)**: buy water, weed trimmers, and pesticide.
- **Currency 3 (provisional label)**: receive proceeds from selling harvested fruit.
- Final currency names and symbols are intentionally undecided.

The three assets are planned as transferable tokens on World Chain. This is a product target, not a claim that token contracts, liquidity, or real-money trading are already deployed.

## Current implementation

- React + Vite client with farm, plot, balance, and crop-action screens.
- Node.js API with server-authoritative crop timers and farm actions.
- PostgreSQL persistence using JSONB farm state and transaction-level row locking.
- Automatic creation of the `farms`, `auth_nonces`, and `auth_sessions` tables at API startup; SQL schemas are also documented in `apps/api/migrations/`.
- Development-only in-memory storage when `DATABASE_URL` is absent. Development farms use clearly isolated demo balances; newly created production farms start with zero balances and receive no automatic currency issuance.
- Production startup refuses to run without `DATABASE_URL`.
- Shared PostgreSQL connection pool, one-time alphanumeric nonce storage, and hashed-session storage are implemented and unit-tested.
- SIWE wallet login is integrated with MiniKit 2.x: nonce issuance, backend signature verification through the official MiniKit SIWE helper, exact app-origin and World Chain (480) checks, expiry/issued-at checks, and an HttpOnly session cookie.
- Farm ownership is derived from the authenticated wallet session; browser-supplied owner IDs are no longer accepted. Local development retains an explicit demo identity; production requires a valid session.
- World ID verification remains a separate, optional anti-sybil layer and is not used as a substitute for wallet ownership.
- Crop growth times, starting balances, and maintenance costs are temporary test values, not final economy rules. The confirmed market rule distributes one limited daily FRUIT pool proportionally across all crops using the weight of harvested product still held in player inventories; it is not a variable per-kilo price or a sales-volume price curve. Exact pool size, funding, daily reset time, exhausted-pool policy, and weight precision remain pending.
- Harvesting adds a product lot to the player inventory; it does not mint or credit Currency 3. A separate authenticated market sale consumes inventory and credits Currency 3.
- Harvested lots store crop identity, quantity, and harvest time only. They do not snapshot a fixed sale price.
- The sale endpoint is intentionally disabled (HTTP 503) until the shared daily-pool settlement is implemented and tested. Unsold harvested inventory remains in the market-weight denominator across subsequent daily pools until it is sold. Inventory remains stored safely; no Currency 3 is credited at harvest.
- Harvest and sale movements are recorded in the farm transaction history and displayed in the market screen.
- Configurable in-game staking engine: server-time reward accrual, principal deposits/withdrawals, optional lock duration, and reward claims are persisted with PostgreSQL row locking. Staking is disabled by default and has no preset yield.
- Farm crop definitions and maintenance costs are stored in PostgreSQL and can be changed only through the admin wallet plus session-bound second factor. Every change is audited. New plantings snapshot their crop terms, so later configuration changes do not alter the cost or growth duration of crops already growing. Crop sale settlement is deliberately excluded from this configuration pending implementation of the confirmed shared daily FRUIT-pool formula.
- No real tokens, on-chain staking contracts, DEX liquidity, or live trading are enabled.

## Wallet authentication configuration

The API exposes `GET /api/auth/nonce`, `POST /api/auth/verify`, `GET /api/auth/me`, and `POST /api/auth/logout`. It also exposes authenticated `GET /api/staking` and `POST /api/staking/actions` (`stake`, `unstake`, `claim`). The frontend uses `MiniKit.walletAuth()` from the installed MiniKit 2.0.3 SDK and sends the signed SIWE payload to the API. Production requires `APP_ORIGIN`; for split-origin hosting, configure `CORS_ORIGIN` and `COOKIE_SAME_SITE=None`. Never use wildcard origins with credentialed cookies.

## Administrative access foundation

The API includes a fail-closed wallet allowlist: set `ADMIN_WALLET_ADDRESS` to the owner's exact World Chain wallet address to enable read-only access to `GET /api/admin/overview`. If the variable is absent or malformed, no wallet receives administrator access. The endpoint reports the current server-side staking configuration and explicitly states that real tokens are disabled. The API exposes read-only `GET /api/admin/overview` and `GET /api/admin/economy`. After `ADMIN_WALLET_ADDRESS` allowlisting, `POST /api/admin/verify-second-factor` validates an RFC 6238 authenticator code, rejects reused time-steps, and grants a five-minute privilege window bound to the current hashed login session. `POST /api/admin/economy/staking` requires both the allowlisted wallet and that session-bound MFA grant. Crop and maintenance settings are exposed through `GET /api/admin/game-config` and `POST /api/admin/game-config`, with the same MFA requirement and audit trail. Changes are validated, persisted in PostgreSQL, and recorded with before/after state and actor wallet in `admin_audit_log`. A technical ceiling of 10000 basis points and one year lock is enforced; these are safety bounds, not recommended yields or approved game economics. Configure `ADMIN_WALLET_ADDRESS` and `ADMIN_TOTP_SECRET` only as hosting-provider secrets; never commit either value. Real token issuance remains disabled.

## Local development

Requirements: Node.js 20+ and npm 10+.

```bash
npm install
npm run dev:api
```

In a second terminal:

```bash
npm run dev
```

The Vite development server proxies `/api` and `/health` to `http://127.0.0.1:3001`. Override this with `API_PROXY_TARGET` if the API runs elsewhere.

## PostgreSQL configuration

Set `DATABASE_URL` on the API service to the private/internal connection string supplied by the hosting provider. Set `PGSSL=true` only if that provider requires TLS. Optional pool size: `PG_POOL_MAX` (default 10). Set `APP_ORIGIN` to the exact public frontend origin (scheme + host, no path); production startup refuses to run without it. For a separately hosted frontend, set `CORS_ORIGIN` to its exact HTTPS origin (comma-separated if there are multiple) and `COOKIE_SAME_SITE=None` when frontend and API are cross-site. For same-site or same-origin hosting, keep `COOKIE_SAME_SITE=Lax`. Cross-site cookies require HTTPS. The API rejects origins not on its allowlist and enables credentialed CORS only for those origins.

Staking is disabled unless `STAKING_ENABLED=true`. When enabled, configure `STAKING_REWARD_BPS` (annual basis points) and `STAKING_LOCK_SECONDS` (seconds); defaults are zero. The prototype calculates simple time-proportional rewards from server timestamps and rounds accrued rewards to eight decimal places. These are operator configuration values, not published economic promises. The client cannot choose the rate or unlock period. The current prototype uses whole-number staking amounts; fractional token accounting and on-chain custody remain future work.

Do not commit database credentials. The API automatically creates the farm, authentication, admin settings, and audit tables on startup. SQL schemas are also versioned in `apps/api/migrations/`. In production, missing `DATABASE_URL` is a fatal configuration error rather than silently falling back to volatile storage.

## Deployment notes

For a split frontend/API deployment, configure `VITE_API_URL` at frontend build time to the public API origin, including scheme and host, with no trailing slash. Configure `DATABASE_URL` only on the API service. The browser must never receive the database URL.

## Safety and launch gates

1. Build and test on a test network before handling real assets.
2. Keep the SIWE login flow enabled only with a correctly configured `APP_ORIGIN`, exact CORS allowlist, HTTPS, and production PostgreSQL. Verify World App smart-account signatures through the official MiniKit SIWE verifier before public launch.
3. Nonces are single-use; sessions are stored as hashes and issued in HttpOnly cookies. Farm owner identity is derived from the session, never from a client-supplied owner ID. Local `demo-player` mode is disabled in production.
4. Keep crop timers, inventory, and game rewards server-authoritative.
5. Never store private keys or wallet secrets in the client or repository.
6. Do not promise token price, liquidity, yield, or profit.
7. Obtain legal, tax, security, and World platform reviews before mainnet launch.

## Repository layout

- `apps/web`: React + Vite client, designed for browser and World App integration.
- `apps/api`: Node.js API and persistence layer.
- `apps/api/migrations`: SQL schema migrations.
- `packages/contracts`: planned Solidity contracts; not yet deployed.
- `docs`: product and technical decisions.
