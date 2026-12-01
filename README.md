# Seed Farm World Chain

A new, independent farming mini-app inspired by the gameplay loop described by the project owner. This repository is an original implementation; it does not contain SEED Farm proprietary code or assets.

## Product model

- **SEED**: buy seeds and stake to earn GC.
- **GC**: buy water, weed trimmers, and pesticide.
- **FRUIT**: receive proceeds from selling harvested fruit.

All three assets are intended to be transferable ERC-20 tokens on World Chain. This is a product target, not a claim that token contracts, liquidity, or real-money trading are already deployed.

## Development principles

1. Build and test on a test network before handling real assets.
2. Keep crop timers, inventory, and game rewards server-authoritative.
3. Never store private keys or wallet secrets in the client or repository.
4. Do not promise token price, liquidity, yield, or profit.
5. Obtain legal, tax, security, and World platform reviews before mainnet launch.

## Repository layout

- `apps/web`: React + Vite client, designed for browser and World App integration.
- `apps/api`: Node.js API for game state and health checks.
- `packages/contracts`: planned Solidity contracts; not yet deployed.
- `docs`: product and technical decisions.

## Getting started

Requirements: Node.js 20+ and npm 10+.

```bash
npm install
npm run dev
```

The web app runs on the Vite development server. The API runs separately with `npm run dev:api`.

## Status

Early scaffold. Wallet authentication, World ID, persistent database, staking logic, token contracts, marketplace, and production deployment are not implemented yet.
