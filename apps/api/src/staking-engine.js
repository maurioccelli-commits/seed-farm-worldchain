const YEAR_SECONDS = 365 * 24 * 60 * 60;
const REWARD_PRECISION = 100_000_000;

export function createStakingConfig({
  enabled = false,
  rewardRateBps = 0,
  lockSeconds = 0
} = {}) {
  if (typeof enabled !== "boolean") throw new Error("Invalid staking enabled flag");
  if (!Number.isSafeInteger(rewardRateBps) || rewardRateBps < 0) {
    throw new Error("STAKING_REWARD_BPS must be a non-negative integer");
  }
  if (!Number.isSafeInteger(lockSeconds) || lockSeconds < 0) {
    throw new Error("STAKING_LOCK_SECONDS must be a non-negative integer");
  }
  return Object.freeze({ enabled, rewardRateBps, lockSeconds });
}

export function getStakingConfig(env = process.env) {
  const enabled = env.STAKING_ENABLED === "true";
  const rewardRateBps = env.STAKING_REWARD_BPS === undefined
    ? 0 : Number(env.STAKING_REWARD_BPS);
  const lockSeconds = env.STAKING_LOCK_SECONDS === undefined
    ? 0 : Number(env.STAKING_LOCK_SECONDS);
  return createStakingConfig({ enabled, rewardRateBps, lockSeconds });
}

export function createStakingPosition() {
  return {
    principal: 0,
    accruedRewards: 0,
    stakedAt: null,
    lastAccruedAt: null,
    unlockAt: null
  };
}

function ensurePosition(farm) {
  if (!farm.staking) farm.staking = createStakingPosition();
  return farm.staking;
}

function accrue(position, now, config) {
  if (position.lastAccruedAt === null || position.principal <= 0) {
    position.lastAccruedAt = now;
    return;
  }
  const elapsed = Math.max(0, Math.floor((now - position.lastAccruedAt) / 1000));
  const reward = position.principal * config.rewardRateBps * elapsed /
    (10_000 * YEAR_SECONDS);
  position.accruedRewards = Math.floor(
    (position.accruedRewards + reward) * REWARD_PRECISION
  ) / REWARD_PRECISION;
  position.lastAccruedAt = now;
}

export function snapshotStaking(farm, now = Date.now(), config = createStakingConfig()) {
  const position = structuredClone(farm.staking || createStakingPosition());
  accrue(position, now, config);
  return {
    enabled: config.enabled,
    rewardRateBps: config.rewardRateBps,
    lockSeconds: config.lockSeconds,
    principal: position.principal,
    accruedRewards: position.accruedRewards,
    stakedAt: position.stakedAt,
    unlockAt: position.unlockAt,
    canUnstake: position.principal > 0 &&
      (position.unlockAt === null || now >= Date.parse(position.unlockAt))
  };
}

export function applyStakingAction(farm, action, amount, now = Date.now(), config = createStakingConfig()) {
  if (!config.enabled) throw new Error("Staking is not enabled");
  const position = ensurePosition(farm);
  accrue(position, now, config);

  if (action === "stake") {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Invalid staking amount");
    if (position.principal > 0) throw new Error("An active staking position already exists");
    if (farm.balances.SEED < amount) throw new Error("Insufficient Currency 1");
    farm.balances.SEED -= amount;
    position.principal = amount;
    position.stakedAt = new Date(now).toISOString();
    position.lastAccruedAt = now;
    position.unlockAt = config.lockSeconds > 0
      ? new Date(now + config.lockSeconds * 1000).toISOString()
      : null;
  } else if (action === "unstake") {
    if (position.principal <= 0) throw new Error("No active staking position");
    if (position.unlockAt && now < Date.parse(position.unlockAt)) {
      throw new Error("Staking lock period has not ended");
    }
    farm.balances.SEED += position.principal;
    position.principal = 0;
    position.stakedAt = null;
    position.lastAccruedAt = null;
    position.unlockAt = null;
  } else if (action === "claim") {
    if (position.accruedRewards <= 0) throw new Error("No staking rewards available");
    farm.balances.GC += position.accruedRewards;
    position.accruedRewards = 0;
  } else {
    throw new Error("Unknown staking action");
  }

  farm.staking = position;
  return {
    ...snapshotStaking(farm, now, config),
    balances: { ...farm.balances }
  };
}
