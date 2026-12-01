# System architecture

## Client (apps/web)

Mobile-first React application. It presents the farm and submits player actions to the API. It must not be trusted to decide crop completion, balances, reward amounts, or staking eligibility.

## API (apps/api)

Node.js service. Planned responsibilities:
- Verify World App wallet/authentication proofs on the server.
- Maintain player profiles, plots, inventory, crop lifecycle, and action history.
- Calculate growth from server timestamps.
- Validate spending and reward rules transactionally.
- Enforce idempotency and rate limits for actions.
- Reconcile on-chain deposits, withdrawals, and staking events.

## Database

PostgreSQL is the planned persistent store. The schema will be added after crop and staking rules are confirmed. Financial/game ledger operations should use database transactions and immutable event records.

## Smart contracts

The contracts package is intentionally not deployed or parameterized yet. Before writing production token contracts, confirm:
- Token decimals and supply policy.
- Who can mint and burn each asset.
- Whether GC is minted directly by staking contract or distributed from a funded pool.
- Whether FRUIT is minted on sale or paid from a reserve.
- Emergency pause, ownership transfer, and upgrade policy.
- Audit and testnet acceptance criteria.

## World App integration

Integrate MiniKit only after selecting the current official SDK version and confirming the required authentication / wallet flows. World ID proof verification must happen on the backend. Never treat a client-provided user ID as proof of identity.

## Security boundary

The browser is untrusted. Secrets, signing keys, privileged contract roles, and database credentials must remain server-side or in secure custody. Never ask a player for a seed phrase.
