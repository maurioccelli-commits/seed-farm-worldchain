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
