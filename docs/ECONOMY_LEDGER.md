# Economy ledger — design constraints

This document records the agreed currency roles without inventing numerical economics.

| Asset | Earn / acquire | Spend / use |
|---|---|---|
| SEED | External acquisition; any project-approved distribution | Buy seeds; stake |
| GC | Earned through SEED staking according to published rules | Water, weed trimmers, pesticide |
| FRUIT | Received when harvested fruit is sold | Tradable asset; additional in-game uses are not yet specified |

## Required invariants

- Every balance change must have a traceable ledger entry.
- The same game action must not pay twice if a request is retried.
- Staking rewards must be calculated from confirmed stake and published parameters.
- No crop harvest may create FRUIT outside the configured sale/reward process.
- Token supply changes must match the relevant on-chain contract events.
- UI balances are display data; the ledger and chain are authoritative according to asset type.

## Parameters still awaiting confirmation

No staking APR, GC-per-SEED rate, lock duration, token supply, crop growth time, yield, sale price, or transaction fee is assumed in code yet.

## Dynamic crop market — pending design

The owner has defined one market rule: harvested crops do not have a fixed sale value. The amount credited in Currency 3 must vary according to how much has been sold during the day, following supply and demand.

Until the complete formula is approved:

- Harvesting creates inventory only; it does not credit Currency 3.
- Inventory lots store crop identity, quantity, and harvest time, not a sale price.
- Player sales remain disabled; the API returns HTTP 503 and does not consume inventory.
- No fixed reward, minimum price, maximum price, reference price, or daily volume target may be inferred or enabled by implementation.

The following design decisions remain open and must be agreed before enabling sales:

- Whether each crop has its own daily market or all crops share one market.
- Which daily sales volume is measured and how that volume changes the price.
- Whether the price is calculated per sale, periodically, or once per day.
- The reference price and any permitted lower/upper bounds, if any.
- The market-day timezone and reset boundary.
- Whether a sale uses the price shown when the player confirms it or the price at transaction settlement.
- Anti-manipulation controls, transaction limits, and handling of simultaneous sales.

When approved, market calculation, inventory deduction, Currency 3 credit, and the ledger entry must occur atomically on the server. Repeated requests must not duplicate a sale or payout.
