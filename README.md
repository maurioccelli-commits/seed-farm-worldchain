# Seed Farm World Chain

A new, independent farming mini-app inspired by the gameplay loop described by the project owner. This repository is an original implementation; it does not contain SEED Farm proprietary code or assets.

## Product model

- **SEED**: buy seeds and stake to earn GC.
- **GC**: buy water, weed trimmers, and pesticide.
- **FRUIT**: receive proceeds from selling harvested fruit.

The three assets are planned as transferable tokens on World Chain. This is a product target, not a claim that token contracts, liquidity, or real-money trading are already deployed.

## Current implementation

- React + Vite client with farm, plot, balance, and crop-action screens.
- Node.js API with server-authoritative crop timers and farm actions.
- PostgreSQL persistence using JSONB farm state and transaction-level row locking.
- Automatic creation of the initial `farms` table at API startup; schema also documented in `apps/api/migrations/001_initial.sql`.
- Development-only in-memory storage when `DATABASE_URL` is absent.
- Production startup refuses to run without `DATABASE_URL`.
- World App detection is only a UI hint; World ID authentication and wallet connection are not yet implemented.
- All crop prices, growth times, starting balances, and rewards are temporary test values, not final economy rules.
- No real tokens, staking contracts, DEX liquidity, or live trading are enabled.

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

Set `DATABASE_URL` on the API service to the private/internal connection string supplied by the hosting provider. Set `PGSSL=true` only if that provider requires TLS. Optional pool size: `PG_POOL_MAX` (default 10). For a separately hosted frontend, set `CORS_ORIGIN` to its exact HTTPS origin (comma-separated if there are multiple). The API rejects origins not on that allowlist. For a same-origin reverse proxy, `CORS_ORIGIN` can remain empty.

Do not commit database credentials. The API automatically creates the initial table on startup. In production, missing `DATABASE_URL` is a fatal configuration error rather than silently falling back to volatile storage.

## Deployment notes

For a split frontend/API deployment, configure `VITE_API_URL` at frontend build time to the public API origin, including scheme and host, with no trailing slash. Configure `DATABASE_URL` only on the API service. The browser must never receive the database URL.

## Safety and launch gates

1. Build and test on a test network before handling real assets.
2. Authenticate each player server-side (World ID / MiniKit proof verification) before exposing personal farm data. The current `demo-player` client identity is prototype-only and is not safe for public users.
3. Keep crop timers, inventory, and game rewards server-authoritative.
4. Never store private keys or wallet secrets in the client or repository.
5. Do not promise token price, liquidity, yield, or profit.
6. Obtain legal, tax, security, and World platform reviews before mainnet launch.

## Repository layout

- `apps/web`: React + Vite client, designed for browser and World App integration.
- `apps/api`: Node.js API and persistence layer.
- `apps/api/migrations`: SQL schema migrations.
- `packages/contracts`: planned Solidity contracts; not yet deployed.
- `docs`: product and technical decisions.
