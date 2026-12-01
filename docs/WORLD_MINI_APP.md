# World Mini App integration and launch constraints

## SDK integration

The web client now installs the official `@worldcoin/minikit-js` provider and detects whether it is running inside World App. The same React app remains usable in a normal browser.

Official setup reference: https://docs.world.org/mini-apps/quick-start/installing

## Before enabling wallet actions

- Register the app in the World Developer Portal and configure its production domain.
- Implement wallet authentication with server-side verification.
- Treat the browser as untrusted; never credit balances based only on client callbacks.
- Use the official testing flow and test on a real World App device before submission.
- Use World usernames in the UI where available; do not expose wallet addresses unnecessarily.

## Product and review constraints

The current World Mini App guidelines include these relevant restrictions:
- Keep a distinct third-party brand; do not imply official World endorsement or use the World logo.
- Avoid chance-based prize mechanics.
- Do not sell memberships or subscriptions that increase staking yield or financial returns.
- Do not offer or promote token pre-sales.

Guidelines: https://docs.world.org/mini-apps/guidelines/app-guidelines

## Project implications

- Staking rules must be transparent and must not be enhanced by paid membership tiers.
- Do not add loot boxes, random token prizes, or paid chance-based rewards.
- Do not conduct token pre-sales through the Mini App.
- Any token transfer, staking, or trading feature must be reviewed against the current platform terms and applicable law before mainnet launch.
- Mainnet is the intended production destination, but development and acceptance testing must occur on a test network first.
