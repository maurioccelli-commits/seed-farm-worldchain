# Product specification — initial decisions

## Currency roles

- **SEED**: used to purchase seeds and to stake for GC production.
- **GC**: used to purchase water, weed trimmers, and pesticide for pest control.
- **FRUIT**: received as the reward/payment when harvested fruit is sold.

The owner has requested that all three assets ultimately be independently transferable and tradable. No exchange listing, liquidity, market price, or redemption is guaranteed by this specification.

## Core gameplay loop

1. Acquire SEED.
2. Buy seeds with SEED and plant them in available plots.
3. Stake SEED under published terms to accrue GC.
4. Spend GC on water, weed removal, and pest treatment.
5. Grow and harvest crops.
6. Sell harvested fruit and receive FRUIT.

## Visual direction

Realistic farm aesthetic: natural greens, soil, crop illustrations, field scenes, clear plot states, responsive mobile-first layout.

## Unresolved rules — do not invent

The following must be learned from public documentation or specified by the project owner before implementation:
- Seed catalogue, prices, crop growth times, yields, and harvest values.
- Water consumption and watering frequency.
- Weed and pest appearance rates and their production impact.
- GC emission formula, staking tiers, lock periods, caps, and withdrawal rules.
- Token supplies, decimals, mint/burn permissions, distribution, and fees.
- Whether FRUIT is minted on sale or transferred from a funded reward pool.
- Marketplace matching, fees, liquidity, and supported quote assets.

## Safety and launch gates

- Testnet first, despite mainnet being the intended production network.
- Independent smart-contract audit before mainnet.
- Server-authoritative gameplay with replay/idempotency protection.
- Wallet ownership verification; never request seed phrases or private keys.
- Legal and tax review for transferable tokens and staking rewards.
