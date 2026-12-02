import express from "express";
import { verifySiweMessage } from "@worldcoin/minikit-js/siwe";
import { validateSiwePayload } from "./siwe-guard.js";
import { DEFAULT_GAME_CONFIG } from "./farm-engine.js";
import { farmRepository } from "./farm-repository.js";
import { authStore } from "./auth-store.js";
import { resolveAppOrigin } from "./origin-config.js";
import { readCookie } from "./cookie-utils.js";
import { getStakingConfig, snapshotStaking } from "./staking-engine.js";
import { isAdminWallet } from "./admin-auth.js";
import { verifyTotp } from "./admin-totp.js";
import { adminTotpStore } from "./admin-totp-store.js";
import { adminConfigStore } from "./admin-config-store.js";
import { adminGameConfigStore } from "./admin-game-config-store.js";

const app = express();
let stakingConfig = getStakingConfig();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

const appOrigin = resolveAppOrigin(process.env.APP_ORIGIN, { production: process.env.NODE_ENV === "production" });
const allowedOrigins = new Set(
  [...(process.env.CORS_ORIGIN || "").split(","), appOrigin]
    .map(value => value.trim()).filter(Boolean)
);
const cookieName = "seed_farm_session";
const nonceCookieName = "seed_farm_nonce";
const cookieSameSite = (process.env.COOKIE_SAME_SITE || "Lax").toLowerCase();
if (!["lax", "strict", "none"].includes(cookieSameSite)) throw new Error("COOKIE_SAME_SITE must be Lax, Strict or None");
if (cookieSameSite === "none" && process.env.NODE_ENV === "production" && !appOrigin) {
  throw new Error("APP_ORIGIN is required when COOKIE_SAME_SITE=None");
}

app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && allowedOrigins.size && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  return next();
});

function requireTrustedOrigin(req, res, next) {
  const origin = req.get("origin");
  if (process.env.NODE_ENV === "production" && (!origin || !allowedOrigins.has(origin))) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  if (origin && allowedOrigins.size && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  return next();
}


function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const sameSite = cookieSameSite[0].toUpperCase() + cookieSameSite.slice(1);
  res.append("Set-Cookie", `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=604800${secure}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const sameSite = cookieSameSite[0].toUpperCase() + cookieSameSite.slice(1);
  res.append("Set-Cookie", `${cookieName}=; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=0${secure}`);
}

function setNonceCookie(res, nonce) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const sameSite = cookieSameSite[0].toUpperCase() + cookieSameSite.slice(1);
  res.append("Set-Cookie", `${nonceCookieName}=${encodeURIComponent(nonce)}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=300${secure}`);
}

function clearNonceCookie(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const sameSite = cookieSameSite[0].toUpperCase() + cookieSameSite.slice(1);
  res.append("Set-Cookie", `${nonceCookieName}=; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=0${secure}`);
}

async function requireAuth(req, res, next) {
  try {
    const token = readCookie(req, cookieName);
    const session = token ? await authStore.getSession(token) : null;
    if (session) {
      req.user = { walletAddress: session.walletAddress, ownerId: session.walletAddress };
      req.sessionToken = token;
      return next();
    }
    if (process.env.NODE_ENV !== "production") {
      req.user = { walletAddress: null, ownerId: "demo-player", demo: true };
      return next();
    }
    return res.status(401).json({ error: "Iniciá sesión con World App para acceder a tu granja." });
  } catch (error) {
    console.error("Session lookup failed:", error);
    return res.status(503).json({ error: "No se pudo validar la sesión" });
  }
}

async function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (!isAdminWallet(req.user.walletAddress)) {
      return res.status(403).json({ error: "Acceso reservado a la wallet administradora." });
    }
    return next();
  });
}

async function requireAdminMfa(req, res, next) {
  return requireAdmin(req, res, async () => {
    try {
      const verified = req.sessionToken && await adminTotpStore.isVerified(
        req.user.walletAddress, req.sessionToken
      );
      if (!verified) return res.status(403).json({ error: "Verificá el segundo factor para continuar." });
      return next();
    } catch (error) {
      console.error("Admin MFA session lookup failed:", error);
      return res.status(503).json({ error: "No se pudo validar el segundo factor." });
    }
  });
}

app.get("/health", async (_req, res) => {
  try {
    await farmRepository.ping();
    res.json({ status: "ok", service: "seed-farm-api", version: "0.4.0",
      stage: "staking-engine", persistence: farmRepository.mode, realTokensEnabled: false,
      stakingEnabled: stakingConfig.enabled });
  } catch {
    res.status(503).json({ status: "degraded", service: "seed-farm-api",
      persistence: farmRepository.mode, realTokensEnabled: false });
  }
});

app.get("/api/game/config", async (_req, res) => {
  try { return res.json({ ...(await adminGameConfigStore.getConfig()), note: "Valores temporales de prueba; no son reglas económicas finales." }); }
  catch (error) { console.error("Game config read failed:", error); return res.status(503).json({ error: "No se pudo cargar la configuración del juego" }); }
});

app.get("/api/auth/nonce", async (_req, res) => {
  try {
    const nonce = await authStore.issueNonce();
    setNonceCookie(res, nonce);
    return res.json({ nonce });
  } catch (error) {
    console.error("Nonce creation failed:", error);
    return res.status(503).json({ error: "No se pudo iniciar la autenticación" });
  }
});

app.post("/api/auth/verify", requireTrustedOrigin, async (req, res) => {
  const { payload, nonce } = req.body ?? {};
  if (!payload || typeof payload !== "object" || typeof payload.message !== "string" ||
      typeof payload.signature !== "string" || typeof payload.address !== "string" ||
      typeof nonce !== "string" || !/^[a-zA-Z0-9]{8,128}$/.test(nonce)) {
    return res.status(400).json({ error: "Payload SIWE incompleto o inválido" });
  }
  if (!appOrigin) return res.status(503).json({ error: "APP_ORIGIN debe configurarse antes de habilitar wallet login" });
  if (readCookie(req, nonceCookieName) !== nonce) {
    return res.status(401).json({ error: "Nonce no vinculado a esta sesión del navegador. Volvé a iniciar el acceso." });
  }

  try {
    validateSiwePayload(payload, nonce, appOrigin);

    const verification = await verifySiweMessage(payload, nonce, "Sign in to World Chain Farm");
    if (!verification?.isValid || verification.siweMessageData?.address?.toLowerCase() !== payload.address.toLowerCase()) {
      return res.status(401).json({ error: "La firma de la wallet no pudo verificarse." });
    }
    const consumed = await authStore.consumeNonce(nonce);
    if (!consumed) return res.status(401).json({ error: "El nonce ya fue usado o venció. Volvé a intentar." });

    const token = await authStore.createSession(payload.address);
    setSessionCookie(res, token);
    clearNonceCookie(res);
    return res.json({ authenticated: true, walletAddress: payload.address.toLowerCase() });
  } catch (error) {
    console.error("SIWE verification failed:", error);
    return res.status(401).json({ error: "No se pudo verificar el inicio de sesión." });
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ authenticated: !req.user.demo, demo: Boolean(req.user.demo), walletAddress: req.user.walletAddress });
});

app.post("/api/auth/logout", requireTrustedOrigin, async (req, res) => {
  try {
    const token = readCookie(req, cookieName);
    if (token) await authStore.deleteSession(token);
    clearSessionCookie(res);
    return res.json({ authenticated: false });
  } catch (error) {
    console.error("Logout failed:", error);
    return res.status(503).json({ error: "No se pudo cerrar la sesión" });
  }
});

app.post("/api/admin/verify-second-factor", requireTrustedOrigin, requireAdmin, async (req, res) => {
  const { code } = req.body ?? {};
  if (!process.env.ADMIN_TOTP_SECRET) {
    return res.status(503).json({ error: "El segundo factor administrativo todavía no está configurado." });
  }
  let matchedStep;
  try {
    matchedStep = verifyTotp(code, process.env.ADMIN_TOTP_SECRET, Date.now());
  } catch (error) {
    console.error("Admin TOTP secret configuration is invalid:", error);
    return res.status(503).json({ error: "El segundo factor está mal configurado." });
  }
  if (matchedStep === null) {
    return res.status(401).json({ error: "Código de autenticación inválido o vencido." });
  }
  try {
    const accepted = await adminTotpStore.consumeStepAndGrant(req.user.walletAddress, matchedStep, req.sessionToken);
    if (!accepted) return res.status(409).json({ error: "Este código ya fue utilizado. Esperá al siguiente código." });
    return res.json({
      verified: true,
      permissions: "staking-settings-for-five-minutes",
      note: "Segundo factor validado para esta sesión. Los cambios permitidos quedan registrados en auditoría."
    });
  } catch (error) {
    console.error("Admin second-factor verification failed:", error);
    return res.status(503).json({ error: "No se pudo registrar el uso del código." });
  }
});

app.get("/api/admin/overview", requireAdmin, async (_req, res) => {
  try {
    stakingConfig = await adminConfigStore.getStakingConfig();
    return res.json({
    authorized: true,
    staking: {
      enabled: stakingConfig.enabled,
      rewardRateBps: stakingConfig.rewardRateBps,
      lockSeconds: stakingConfig.lockSeconds
    },
    currencies: ["Moneda 1", "Moneda 2", "Moneda 3"],
    realTokensEnabled: false,
    adminActionsEnabled: Boolean(process.env.ADMIN_WALLET_ADDRESS && process.env.ADMIN_TOTP_SECRET),
    security: {
      secondFactorRequiredForChanges: true,
      secondFactorConfigured: Boolean(process.env.ADMIN_TOTP_SECRET),
      note: "Las modificaciones requieren wallet autorizada y segundo factor temporal vinculado a esta sesión."
    }
    });
  } catch (error) {
    console.error("Admin overview read failed:", error);
    return res.status(503).json({ error: "No se pudo cargar el resumen administrativo." });
  }
});

app.get("/api/admin/game-config", requireAdmin, async (_req, res) => {
  try { return res.json({ config: await adminGameConfigStore.getConfig(), audit: await adminGameConfigStore.getRecentAudit(25) }); }
  catch (error) { console.error("Admin game config read failed:", error); return res.status(503).json({ error: "No se pudo cargar la configuración de cultivos" }); }
});

app.post("/api/admin/game-config", requireTrustedOrigin, requireAdminMfa, async (req, res) => {
  try { const result = await adminGameConfigStore.updateConfig(req.user.walletAddress, req.body); return res.json({ updated: true, config: result.after, auditRecorded: true }); }
  catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Invalid settings" }); }
});

app.get("/api/admin/economy", requireAdmin, async (_req, res) => {
  try {
    return res.json({
      staking: await adminConfigStore.getStakingConfig(),
      audit: await adminConfigStore.getRecentAudit(25),
      realTokensEnabled: false
    });
  } catch (error) {
    console.error("Admin economy read failed:", error);
    return res.status(503).json({ error: "No se pudo cargar la configuración económica." });
  }
});

app.post("/api/admin/economy/staking", requireTrustedOrigin, requireAdminMfa, async (req, res) => {
  try {
    const result = await adminConfigStore.updateStakingConfig(req.user.walletAddress, req.body);
    stakingConfig = result.after;
    return res.json({
      updated: true,
      staking: stakingConfig,
      auditRecorded: true,
      realTokensEnabled: false
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid settings";
    return res.status(400).json({ error: message });
  }
});

app.get("/api/staking", requireAuth, async (req, res) => {
  try {
    const farm = await farmRepository.getFarm(req.user.ownerId);
    stakingConfig = await adminConfigStore.getStakingConfig();
    return res.json({
      ...snapshotStaking(farm, Date.now(), stakingConfig),
      currency1Balance: farm.balances.SEED,
      currency2Balance: farm.balances.GC,
      realTokensEnabled: false
    });
  } catch (error) {
    console.error("Staking read failed:", error);
    return res.status(503).json({ error: "No se pudo cargar el staking" });
  }
});

app.post("/api/staking/actions", requireTrustedOrigin, requireAuth, async (req, res) => {
  const { action, amount } = req.body ?? {};
  if (!["stake", "unstake", "claim"].includes(action)) {
    return res.status(400).json({ error: "Acción de staking inválida" });
  }
  if (action === "stake" && (!Number.isSafeInteger(amount) || amount <= 0)) {
    return res.status(400).json({ error: "La cantidad debe ser un entero positivo" });
  }
  try {
    stakingConfig = await adminConfigStore.getStakingConfig();
    return res.json(await farmRepository.applyStakingAction(
      req.user.ownerId, action, amount, Date.now(), stakingConfig
    ));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(400).json({ error: message });
  }
});

app.get("/api/farm", requireAuth, async (req, res) => {
  try {
    return res.json(await farmRepository.getFarm(req.user.ownerId));
  } catch (error) {
    console.error("Farm read failed:", error);
    return res.status(503).json({ error: "No se pudo cargar la granja" });
  }
});

app.post("/api/farm/inventory/sell", requireTrustedOrigin, requireAuth, async (req, res) => {
  const { cropId, quantity } = req.body ?? {};
  if (typeof cropId !== "string" || !/^[a-z][a-z0-9_-]{0,31}$/.test(cropId) ||
      !Number.isSafeInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: "Cultivo o cantidad inválidos" });
  }
  try {
    const sale = await farmRepository.sellInventory(req.user.ownerId, cropId, quantity, Date.now());
    return res.json(sale);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return res.status(400).json({ error: message });
  }
});

app.post("/api/farm/plots/:plotId/actions", requireTrustedOrigin, requireAuth, async (req, res) => {
  const { plotId } = req.params;
  const { action, cropId } = req.body ?? {};
  if (!/^[1-9][0-9]?$/.test(plotId)) return res.status(400).json({ error: "Parcela inválida" });
  try {
    const gameConfig = await adminGameConfigStore.getConfig();
    return res.json(await farmRepository.applyAction(req.user.ownerId, action, plotId, Date.now(), cropId || "tomato", gameConfig));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    if (["Plot not found", "Unknown crop"].includes(message)) return res.status(404).json({ error: message });
    if (["Database unavailable"].includes(message)) return res.status(503).json({ error: "Servicio temporalmente no disponible" });
    return res.status(400).json({ error: message });
  }
});

const port = Number(process.env.PORT || 3001);
async function start() {
  if (process.env.NODE_ENV === "production" && !appOrigin) {
    throw new Error("APP_ORIGIN is required in production to validate SIWE domains");
  }
  await farmRepository.initialize();
  await authStore.initialize();
  await adminTotpStore.initialize();
  stakingConfig = await adminConfigStore.initialize(stakingConfig);
  await adminGameConfigStore.initialize(DEFAULT_GAME_CONFIG);
  app.listen(port, "0.0.0.0", () => console.log(`Seed Farm API listening on ${port} (persistence: ${farmRepository.mode})`));
}
start().catch(error => {
  console.error("API startup failed:", error);
  process.exit(1);
});
