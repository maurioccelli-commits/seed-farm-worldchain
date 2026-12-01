import express from "express";
import { ACTION_COSTS, CROPS, applyFarmAction, createFarm, snapshotFarm } from "./farm-engine.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

// Temporary in-memory store for gameplay testing. Replace with PostgreSQL before production.
const farms = new Map();
const getFarm = (ownerId) => {
  if (!farms.has(ownerId)) farms.set(ownerId, createFarm(ownerId));
  return farms.get(ownerId);
};

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "seed-farm-api", version: "0.2.0",
    stage: "gameplay-prototype", persistence: "in-memory", realTokensEnabled: false });
});

app.get("/api/game/config", (_req, res) => {
  res.json({ crops: Object.values(CROPS), actionCosts: ACTION_COSTS,
    note: "Valores temporales de prueba; no son tasas ni reglas económicas finales." });
});

app.get("/api/farm/:ownerId", (req, res) => {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(req.params.ownerId))
    return res.status(400).json({ error: "Invalid ownerId" });
  return res.json(snapshotFarm(getFarm(req.params.ownerId)));
});

app.post("/api/farm/:ownerId/plots/:plotId/actions", (req, res) => {
  const { ownerId, plotId } = req.params;
  const { action, cropId } = req.body ?? {};
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(ownerId))
    return res.status(400).json({ error: "Invalid ownerId" });
  try {
    const farm = getFarm(ownerId);
    const updated = applyFarmAction(farm, action, plotId, Date.now(), cropId || "tomato");
    return res.json(updated);
  } catch (error) {
    const status = ["Plot not found", "Unknown crop"].includes(error.message) ? 404 : 400;
    return res.status(status).json({ error: error.message });
  }
});

const port = Number(process.env.PORT || 3001);
app.listen(port, "0.0.0.0", () => console.log(`Seed Farm API listening on ${port}`));
