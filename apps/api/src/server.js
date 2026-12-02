import express from "express";
import { ACTION_COSTS, CROPS } from "./farm-engine.js";
import { farmRepository } from "./farm-repository.js";
import { authStore } from "./auth-store.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

const allowedOrigins = new Set(
  (process.env.CORS_ORIGIN || "").split(",").map(value => value.trim()).filter(Boolean)
);
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && allowedOrigins.size && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  return next();
});

app.get("/health", async (_req, res) => {
  try {
    await farmRepository.ping();
    res.json({ status: "ok", service: "seed-farm-api", version: "0.3.0",
      stage: "gameplay-prototype", persistence: farmRepository.mode, realTokensEnabled: false });
  } catch {
    res.status(503).json({ status: "degraded", service: "seed-farm-api",
      persistence: farmRepository.mode, realTokensEnabled: false });
  }
});

app.get("/api/game/config", (_req, res) => {
  res.json({ crops: Object.values(CROPS), actionCosts: ACTION_COSTS,
    note: "Valores temporales de prueba; no son tasas ni reglas económicas finales." });
});

app.get("/api/farm/:ownerId", requirePrototypeAccess, async (req, res) => {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(req.params.ownerId))
    return res.status(400).json({ error: "Invalid ownerId" });
  try {
    return res.json(await farmRepository.getFarm(req.params.ownerId));
  } catch (error) {
    console.error("Farm read failed:", error);
    return res.status(503).json({ error: "No se pudo cargar la granja" });
  }
});

app.post("/api/farm/:ownerId/plots/:plotId/actions", requirePrototypeAccess, async (req, res) => {
  const { ownerId, plotId } = req.params;
  const { action, cropId } = req.body ?? {};
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(ownerId))
    return res.status(400).json({ error: "Invalid ownerId" });
  try {
    return res.json(await farmRepository.applyAction(ownerId, action, plotId, Date.now(), cropId || "tomato"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    if (["Plot not found", "Unknown crop"].includes(message)) return res.status(404).json({ error: message });
    if (["Database unavailable"].includes(message)) return res.status(503).json({ error: "Servicio temporalmente no disponible" });
    return res.status(400).json({ error: message });
  }
});

function requirePrototypeAccess(_req, res, next) {
  if (process.env.NODE_ENV === "production") {
    return res.status(503).json({ error: "La autenticación de wallet (SIWE) aún no está habilitada. Acceso de juego bloqueado hasta verificar la firma y crear una sesión segura." });
  }
  return next();
}

const port = Number(process.env.PORT || 3001);
async function start() {
  await farmRepository.initialize();
  await authStore.initialize();
  app.listen(port, "0.0.0.0", () => console.log(`Seed Farm API listening on ${port} (persistence: ${farmRepository.mode})`));
}
start().catch(error => {
  console.error("API startup failed:", error);
  process.exit(1);
});
