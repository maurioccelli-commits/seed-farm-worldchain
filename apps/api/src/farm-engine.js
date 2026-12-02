export const CROPS = {
  tomato: { id: "tomato", name: "Tomate", seedCost: 5, growSeconds: 3600, fruitReward: 8 },
  strawberry: { id: "strawberry", name: "Frutilla", seedCost: 7, growSeconds: 5400, fruitReward: 12 },
  wheat: { id: "wheat", name: "Trigo", seedCost: 3, growSeconds: 2400, fruitReward: 5 }
};
export const ACTION_COSTS = { water: 2, weed: 3, pesticide: 4 };
export const DEFAULT_GAME_CONFIG = { crops: Object.values(CROPS).map(crop => ({ ...crop, enabled: true })), actionCosts: { ...ACTION_COSTS } };
const PLOT_COUNT = 4;

export function createFarm(ownerId, startingBalances = { SEED: 100, GC: 100, FRUIT: 0 }) {
  if (!ownerId) throw new Error("ownerId is required");
  if (!startingBalances || ["SEED", "GC", "FRUIT"].some(key => !Number.isFinite(startingBalances[key]) || startingBalances[key] < 0)) {
    throw new Error("Starting balances must be finite non-negative numbers");
  }
  return {
    ownerId, balances: { SEED: startingBalances.SEED, GC: startingBalances.GC, FRUIT: startingBalances.FRUIT },
    staking: { principal: 0, accruedRewards: 0, stakedAt: null, lastAccruedAt: null, unlockAt: null },
    inventory: [], transactions: [],
    plots: Array.from({ length: PLOT_COUNT }, (_, index) => ({
      id: index + 1, cropId: null, plantedAt: null, watered: false,
      weeded: false, pestTreated: false, status: "empty"
    })),
    createdAt: new Date().toISOString()
  };
}

export function snapshotFarm(farm, now = Date.now()) {
  return {
    ...farm,
    plots: farm.plots.map(plot => {
      if (!plot.cropId || plot.status === "harvested") return { ...plot };
      const crop = plot.cropConfig || CROPS[plot.cropId];
      if (!crop) return { ...plot, progress: 0, ready: false, remainingSeconds: 0 };
      const elapsed = Math.max(0, Math.floor((now - Date.parse(plot.plantedAt)) / 1000));
      const progress = Math.min(100, Math.floor(elapsed / crop.growSeconds * 100));
      return { ...plot, progress, ready: progress >= 100, cropName: crop.name,
        remainingSeconds: Math.max(0, crop.growSeconds - elapsed) };
    })
  };
}

export function applyFarmAction(farm, action, plotId, now = Date.now(), cropId = "tomato", gameConfig = DEFAULT_GAME_CONFIG) {
  const plot = farm.plots.find(item => item.id === Number(plotId));
  if (!plot) throw new Error("Plot not found");
  if (action === "plant") {
    const crop = gameConfig.crops.find(item => item.id === cropId && item.enabled);
    if (plot.cropId && plot.status !== "harvested") throw new Error("Plot is occupied");
    if (!crop) throw new Error("Unknown or disabled crop");
    if (farm.balances.SEED < crop.seedCost) throw new Error("Insufficient SEED");
    farm.balances.SEED -= crop.seedCost;
    Object.assign(plot, { cropId: crop.id, cropConfig: { ...crop }, plantedAt: new Date(now).toISOString(),
      watered: false, weeded: false, pestTreated: false, status: "growing" });
    return snapshotFarm(farm, now);
  }
  if (!plot.cropId || plot.status === "harvested") throw new Error("Plot is empty");
  if (action === "harvest") {
    const state = snapshotFarm(farm, now).plots.find(item => item.id === plot.id);
    if (!state.ready) throw new Error("Crop is not ready");
    const harvestedCrop = plot.cropConfig || CROPS[plot.cropId];
    farm.inventory ||= [];
    const harvestedAt = new Date(now).toISOString();
    farm.inventory.push({
      cropId: harvestedCrop.id, cropName: harvestedCrop.name, quantity: 1,
      saleReward: harvestedCrop.fruitReward, harvestedAt
    });
    farm.transactions ||= [];
    farm.transactions.push({ type: "harvest", cropId: harvestedCrop.id, cropName: harvestedCrop.name,
      quantity: 1, unitSaleValue: harvestedCrop.fruitReward, occurredAt: harvestedAt });
    Object.assign(plot, { cropId: null, cropConfig: null, plantedAt: null, watered: false, weeded: false,
      pestTreated: false, status: "harvested" });
  } else if (["water", "weed", "pesticide"].includes(action)) {
    const flag = action === "water" ? "watered" : action === "weed" ? "weeded" : "pestTreated";
    if (plot[flag]) throw new Error("Action already applied to this crop");
    const cost = gameConfig.actionCosts[action];
    if (!Number.isSafeInteger(cost) || cost < 0) throw new Error("Invalid action cost configuration");
    if (farm.balances.GC < cost) throw new Error("Insufficient GC");
    farm.balances.GC -= cost;
    plot[flag] = true;
  } else throw new Error("Unknown action");
  return snapshotFarm(farm, now);
}


export function sellInventory(farm, cropId, quantity, now = Date.now()) {
  if (typeof cropId !== "string" || !cropId) throw new Error("Invalid crop");
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error("Quantity must be a positive integer");
  farm.inventory ||= [];
  const available = farm.inventory
    .filter(lot => lot.cropId === cropId)
    .reduce((sum, lot) => sum + lot.quantity, 0);
  if (available < quantity) throw new Error("Insufficient inventory");

  let remaining = quantity;
  let proceeds = 0;
  const nextInventory = [];
  for (const lot of farm.inventory) {
    if (lot.cropId !== cropId || remaining === 0) {
      nextInventory.push(lot);
      continue;
    }
    const sold = Math.min(remaining, lot.quantity);
    proceeds += sold * lot.saleReward;
    remaining -= sold;
    if (lot.quantity > sold) nextInventory.push({ ...lot, quantity: lot.quantity - sold });
  }
  if (!Number.isSafeInteger(proceeds) || proceeds < 0) throw new Error("Invalid sale proceeds");
  farm.inventory = nextInventory;
  farm.balances.FRUIT += proceeds;
  farm.transactions ||= [];
  farm.transactions.push({ type: "sale", cropId, quantity, proceeds, occurredAt: new Date(now).toISOString() });
  return { ...farm, inventory: structuredClone(farm.inventory), transactions: structuredClone(farm.transactions), balances: { ...farm.balances }, soldQuantity: quantity, proceeds };
}
