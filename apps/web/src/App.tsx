import { useCallback, useEffect, useState } from "react";
import { MiniKit } from "@worldcoin/minikit-js";

type Plot = {
  id: number; cropId: string | null; cropName?: string; status: string;
  progress?: number; ready?: boolean; remainingSeconds?: number;
  watered: boolean; weeded: boolean; pestTreated: boolean;
};
type InventoryLot = { cropId: string; cropName: string; quantity: number; saleReward: number; harvestedAt: string };
type FarmTransaction = { type: "harvest" | "sale"; cropId: string; cropName?: string; quantity: number; unitSaleValue?: number; proceeds?: number; occurredAt: string };
type Farm = {
  ownerId: string;
  balances: { SEED: number; GC: number; FRUIT: number };
  plots: Plot[];
  inventory: InventoryLot[];
  transactions: FarmTransaction[];
};
type Crop = { id: string; name: string; seedCost: number; growSeconds: number; fruitReward: number; enabled: boolean };
type GameConfig = { crops: Crop[]; actionCosts: { water: number; weed: number; pesticide: number } };
type Auth = { authenticated: boolean; demo?: boolean; walletAddress: string | null };
type Staking = { enabled: boolean; rewardRateBps: number; lockSeconds: number; principal: number; accruedRewards: number; stakedAt: string | null; unlockAt: string | null; canUnstake: boolean };
type AdminEconomy = { staking: { enabled: boolean; rewardRateBps: number; lockSeconds: number }; audit: Array<{ actorWallet: string; action?: string; before: unknown; after: unknown; createdAt: string }> };
const API = import.meta.env.VITE_API_URL ?? "";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options, credentials: "include", headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "No se pudo completar la operación");
  return data as T;
}
function duration(seconds = 0) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
}

export default function App() {
  const [tab, setTab] = useState("Granja");
  const [farm, setFarm] = useState<Farm | null>(null);
  const [auth, setAuth] = useState<Auth | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [staking, setStaking] = useState<Staking | null>(null);
  const [stakeAmount, setStakeAmount] = useState("10");
  const [stakingBusy, setStakingBusy] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminMfaConfigured, setAdminMfaConfigured] = useState(false);
  const [adminMfaCode, setAdminMfaCode] = useState("");
  const [adminMfaVerified, setAdminMfaVerified] = useState(false);
  const [adminEconomy, setAdminEconomy] = useState<AdminEconomy | null>(null);
  const [adminGameConfig, setAdminGameConfig] = useState<GameConfig | null>(null);
  const [adminGameAudit, setAdminGameAudit] = useState<Array<{ actorWallet: string; action: string; createdAt: string }> | null>(null);
  const [adminEnabled, setAdminEnabled] = useState(false);
  const [adminRate, setAdminRate] = useState("0");
  const [adminLock, setAdminLock] = useState("0");
  const [adminBusy, setAdminBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyPlot, setBusyPlot] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAdmin = useCallback(async () => {
    try {
      const [overview, economy, game] = await Promise.all([
        request<{ security: { secondFactorConfigured: boolean } }>("/api/admin/overview"),
        request<AdminEconomy>("/api/admin/economy"),
        request<{ config: GameConfig; audit: Array<{ actorWallet: string; action: string; createdAt: string }> }>("/api/admin/game-config")
      ]);
      setIsAdmin(true);
      setAdminMfaConfigured(overview.security.secondFactorConfigured);
      setAdminEconomy(economy);
      setAdminGameConfig(game.config);
      setAdminGameAudit(game.audit);
      setAdminEnabled(economy.staking.enabled);
      setAdminRate(String(economy.staking.rewardRateBps));
      setAdminLock(String(economy.staking.lockSeconds));
    } catch {
      setIsAdmin(false);
      setAdminMfaConfigured(false);
      setAdminMfaVerified(false);
      setAdminEconomy(null);
      setAdminGameConfig(null);
      setAdminGameAudit(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    const [nextFarm, config, nextStaking] = await Promise.all([
      request<Farm>("/api/farm"),
      request<{ crops: Crop[] }>("/api/game/config"),
      request<Staking>("/api/staking")
    ]);
    setFarm(nextFarm);
    setCrops(config.crops);
    setStaking(nextStaking);
  }, []);

  useEffect(() => {
    request<Auth>("/api/auth/me").then(async session => {
      setAuth(session);
      await refresh();
      await loadAdmin();
    }).catch(() => setAuth(null)).finally(() => setLoading(false));
  }, [refresh, loadAdmin]);

  async function signIn() {
    setAuthBusy(true); setError(""); setNotice("");
    try {
      if (!MiniKit.isInstalled()) throw new Error("Abrí esta aplicación dentro de World App para conectar tu wallet.");
      const { nonce } = await request<{ nonce: string }>("/api/auth/nonce");
      const result = await MiniKit.walletAuth({
        nonce,
        statement: "Sign in to World Chain Farm",
        expirationTime: new Date(Date.now() + 5 * 60 * 1000)
      });
      if (result.executedWith === "fallback") throw new Error("La autenticación de World App no está disponible en este entorno.");
      await request<{ authenticated: boolean; walletAddress: string }>("/api/auth/verify", {
        method: "POST", body: JSON.stringify({ payload: result.data, nonce })
      });
      const session = await request<Auth>("/api/auth/me");
      setAuth(session);
      await refresh();
      await loadAdmin();
      setNotice("Wallet conectada. Tu granja está vinculada a tu dirección.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo conectar la wallet");
    } finally { setAuthBusy(false); }
  }

  async function signOut() {
    setAuthBusy(true);
    try {
      await request("/api/auth/logout", { method: "POST" });
      setAuth(null); setFarm(null); setStaking(null);
      setIsAdmin(false); setAdminMfaVerified(false); setAdminEconomy(null);
      setNotice("Sesión cerrada.");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo cerrar la sesión"); }
    finally { setAuthBusy(false); }
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (farm?.plots.some(plot => plot.cropId)) refresh().catch(() => undefined);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [farm, refresh]);

  async function act(plotId: number, action: string, cropId?: string) {
    setBusyPlot(plotId); setError(""); setNotice("");
    try {
      const updated = await request<Farm>(`/api/farm/plots/${plotId}/actions`, {
        method: "POST", body: JSON.stringify({ action, cropId })
      });
      setFarm(updated);
      setNotice(action === "plant" ? "¡Semilla plantada!" : action === "harvest" ? "¡Cosecha guardada en tu inventario! Vendela en Mercado para recibir Moneda 3." : "Mantenimiento aplicado.");
    } catch (e) { setError(e instanceof Error ? e.message : "Error inesperado"); }
    finally { setBusyPlot(null); }
  }

  async function sellCrop(cropId: string, quantity: number) {
    setError(""); setNotice(""); setStakingBusy(true);
    try {
      const updated = await request<Farm & { proceeds: number; soldQuantity: number }>("/api/farm/inventory/sell", {
        method: "POST", body: JSON.stringify({ cropId, quantity })
      });
      setFarm(updated);
      setNotice(`Vendiste ${updated.soldQuantity} unidad(es) de ${cropId} y recibiste ${updated.proceeds} de Moneda 3.`);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo vender la cosecha"); }
    finally { setStakingBusy(false); }
  }

  async function stakingAction(action: "stake" | "unstake" | "claim") {
    setStakingBusy(true); setError(""); setNotice("");
    try {
      const amount = Number(stakeAmount);
      if (action === "stake" && (!Number.isSafeInteger(amount) || amount <= 0)) {
        throw new Error("Ingresá una cantidad entera positiva de Moneda 1.");
      }
      await request("/api/staking/actions", {
        method: "POST",
        body: JSON.stringify(action === "stake" ? { action, amount } : { action })
      });
      await refresh();
      setNotice(action === "stake" ? "Stake realizado correctamente." : action === "unstake" ? "Capital retirado de staking." : "Recompensas acreditadas en Moneda 2.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo completar la operación de staking");
    } finally { setStakingBusy(false); }
  }


  async function verifyAdminMfa() {
    setAdminBusy(true); setError(""); setNotice("");
    try {
      await request("/api/admin/verify-second-factor", {
        method: "POST", body: JSON.stringify({ code: adminMfaCode })
      });
      setAdminMfaVerified(true);
      setAdminMfaCode("");
      setNotice("Segundo factor verificado para esta sesión durante cinco minutos.");
    } catch (e) {
      setAdminMfaVerified(false);
      setError(e instanceof Error ? e.message : "No se pudo verificar el segundo factor");
    } finally { setAdminBusy(false); }
  }

  async function saveAdminGameConfig() {
    if (!adminGameConfig) return;
    setAdminBusy(true); setError(""); setNotice("");
    try {
      await request("/api/admin/game-config", {
        method: "POST", body: JSON.stringify(adminGameConfig)
      });
      setAdminMfaVerified(false);
      await loadAdmin();
      await refresh();
      setNotice("Cultivos y costos guardados. Los cambios quedaron registrados en auditoría.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la configuración de cultivos");
    } finally { setAdminBusy(false); }
  }

  function updateCrop(index: number, patch: Partial<Crop>) {
    setAdminGameConfig(current => current ? ({
      ...current,
      crops: current.crops.map((crop, i) => i === index ? { ...crop, ...patch } : crop)
    }) : current);
  }

  async function saveAdminStaking() {
    setAdminBusy(true); setError(""); setNotice("");
    try {
      const rewardRateBps = Number(adminRate);
      const lockSeconds = Number(adminLock);
      if (!Number.isSafeInteger(rewardRateBps) || !Number.isSafeInteger(lockSeconds)) {
        throw new Error("La tasa y el plazo deben ser números enteros.");
      }
      await request("/api/admin/economy/staking", {
        method: "POST",
        body: JSON.stringify({ enabled: adminEnabled, rewardRateBps, lockSeconds })
      });
      setAdminMfaVerified(false);
      await loadAdmin();
      await refresh();
      setNotice("Configuración económica guardada y registrada en auditoría.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar la configuración");
    } finally { setAdminBusy(false); }
  }
  const inventoryByCrop = (farm?.inventory ?? []).reduce((groups, lot) => {
    const current = groups[lot.cropId] ?? { cropName: lot.cropName, quantity: 0, saleValue: 0 };
    current.quantity += lot.quantity;
    current.saleValue += lot.quantity * lot.saleReward;
    groups[lot.cropId] = current;
    return groups;
  }, {} as Record<string, { cropName: string; quantity: number; saleValue: number }>);

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">🌱</span><div><strong>GRANJA</strong><small>Tu granja en World Chain</small></div></div>
      <button className="wallet" disabled={authBusy} onClick={() => auth?.authenticated ? signOut() : signIn()}>{authBusy ? "Conectando…" : auth?.authenticated ? `${auth.walletAddress?.slice(0, 6)}…${auth.walletAddress?.slice(-4)} · Salir` : auth?.demo ? "Web · modo demostración" : "Conectar World App"}</button>
    </header>
    <section className="hero">
      <div className="hero-copy"><span className="eyebrow">TU TIERRA, TU COSECHA</span>
        <h1>Un campo que<br/><em>crece contigo.</em></h1>
        <p>Planta, cuida tus cultivos y cosecha. Tu progreso se calcula en el servidor.</p>
        <button className="primary" onClick={() => setTab("Granja")}>Entrar a mi granja <span>→</span></button>
      </div>
      <div className="hero-art" role="img" aria-label="Paisaje de granja"><div className="sun"/><div className="hill hill-back"/><div className="hill hill-front"/><div className="field-row row-one">🌿　🌱　🌿　🌱　🌿</div><div className="field-row row-two">🌱　🌿　🌱　🌿　🌱</div><div className="barn">🏡</div></div>
    </section>
    <section className="balances">
      <article className="balance seed"><span>🌰</span><div><small>Moneda 1</small><strong>{farm?.balances.SEED.toFixed(2) ?? "—"}</strong><p>Compra de semillas y staking</p></div></article>
      <article className="balance gc"><span>💧</span><div><small>Moneda 2</small><strong>{farm?.balances.GC.toFixed(2) ?? "—"}</strong><p>Agua y herramientas</p></div></article>
      <article className="balance fruit"><span>🍓</span><div><small>Moneda 3</small><strong>{farm?.balances.FRUIT.toFixed(2) ?? "—"}</strong><p>Ventas de cosechas</p></div></article>
    </section>
    <nav className="tabs">{["Granja", "Semillas", "Staking", "Mercado", "Billetera", ...(isAdmin ? ["Administración"] : [])].map(item => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
    {error && <div className="alert error" role="alert">{error}</div>}
    {notice && <div className="alert success" role="status">{notice}</div>}
    {loading ? <section className="content"><p>Cargando tu granja…</p></section> : !auth ? <section className="content placeholder"><span className="eyebrow">ACCESO SEGURO</span><h2>Conectá tu wallet</h2><p>La granja se vincula a tu dirección de World Chain. No compartimos ni solicitamos claves privadas.</p><button className="primary" disabled={authBusy} onClick={signIn}>Conectar con World App</button></section> :
      tab === "Administración" && isAdmin ? <section className="content placeholder">
        <span className="eyebrow">CONTROL DEL PROYECTO</span>
        <h2>Administración económica</h2>
        <p>Los cambios quedan registrados con wallet, valores anteriores y nuevos. Los límites técnicos no representan tasas recomendadas ni reglas económicas definitivas.</p>
        {!adminMfaConfigured ? <p className="note">El segundo factor no está configurado en el servidor. No se permiten modificaciones.</p> :
          <>
            <div className="plant-row">
              <input aria-label="Código de autenticación de seis dígitos" inputMode="numeric" maxLength={6} placeholder="Código autenticador" value={adminMfaCode} onChange={event => setAdminMfaCode(event.target.value.replace(/\D/g, "").slice(0,6))} />
              <button className="secondary" disabled={adminBusy || adminMfaCode.length !== 6} onClick={verifyAdminMfa}>Verificar código</button>
            </div>
            <p className="note">{adminMfaVerified ? "Segundo factor verificado para esta sesión." : "Verificá el código para habilitar cambios durante cinco minutos."}</p>
            <label className="admin-toggle"><input type="checkbox" checked={adminEnabled} onChange={event => setAdminEnabled(event.target.checked)} /> Habilitar staking</label>
            <label className="admin-field">Tasa anual (puntos básicos)
              <input type="number" min="0" max="10000" step="1" value={adminRate} onChange={event => setAdminRate(event.target.value)} />
            </label>
            <label className="admin-field">Bloqueo (segundos)
              <input type="number" min="0" max="31536000" step="1" value={adminLock} onChange={event => setAdminLock(event.target.value)} />
            </label>
            <button className="primary" disabled={adminBusy || !adminMfaVerified || !adminMfaConfigured} onClick={saveAdminStaking}>Guardar staking</button>
            <h3>Configuración de cultivos</h3>
            <p className="note">Los cambios afectan a nuevas plantaciones. Los cultivos que ya están creciendo conservan sus condiciones originales.</p>
            {adminGameConfig?.crops.map((crop, index) => <div className="admin-crop" key={crop.id}>
              <label className="admin-toggle"><input type="checkbox" checked={crop.enabled} onChange={event => updateCrop(index, { enabled: event.target.checked })} /> {crop.name} disponible</label>
              <label className="admin-field">Nombre<input value={crop.name} maxLength={32} onChange={event => updateCrop(index, { name: event.target.value })} /></label>
              <div className="admin-fields-grid">
                <label className="admin-field">Costo de semilla<input type="number" min="0" max="1000000" step="1" value={crop.seedCost} onChange={event => updateCrop(index, { seedCost: Number(event.target.value) })} /></label>
                <label className="admin-field">Crecimiento (segundos)<input type="number" min="60" max="1000000" step="1" value={crop.growSeconds} onChange={event => updateCrop(index, { growSeconds: Number(event.target.value) })} /></label>
                <label className="admin-field">Moneda 3 por unidad vendida<input type="number" min="0" max="1000000" step="1" value={crop.fruitReward} onChange={event => updateCrop(index, { fruitReward: Number(event.target.value) })} /></label>
              </div>
            </div>)}
            <h3>Costos de mantenimiento · Moneda 2</h3>
            {adminGameConfig && (["water", "weed", "pesticide"] as const).map(action => <label className="admin-field" key={action}>{action === "water" ? "Riego" : action === "weed" ? "Desmalezado" : "Tratamiento de plagas"}
              <input type="number" min="0" max="1000000" step="1" value={adminGameConfig.actionCosts[action]} onChange={event => setAdminGameConfig(current => current ? ({ ...current, actionCosts: { ...current.actionCosts, [action]: Number(event.target.value) } }) : current)} />
            </label>)}
            <button className="primary" disabled={adminBusy || !adminMfaVerified || !adminMfaConfigured || !adminGameConfig} onClick={saveAdminGameConfig}>Guardar cultivos y costos</button>
          </>}
        <h3>Últimos cambios</h3>
        {adminEconomy?.audit.length ? <ul className="admin-audit">{adminEconomy.audit.map((entry, index) => <li key={index}><strong>{entry.action ?? "Configuración actualizada"}</strong><small>{entry.actorWallet.slice(0,6)}…{entry.actorWallet.slice(-4)} · {new Date(entry.createdAt).toLocaleString()}</small></li>)}</ul> : <p className="note">Todavía no hay modificaciones registradas.</p>}
        <h3>Historial de cultivos y mantenimiento</h3>
        {adminGameAudit?.length ? <ul className="admin-audit">{adminGameAudit.map((entry, index) => <li key={index}><strong>Configuración de granja actualizada</strong><small>{entry.actorWallet.slice(0,6)}…{entry.actorWallet.slice(-4)} · {new Date(entry.createdAt).toLocaleString()}</small></li>)}</ul> : <p className="note">Todavía no hay cambios de cultivos registrados.</p>}
      </section> :
      tab === "Staking" ? <section className="content placeholder">
        <span className="eyebrow">MONEDA 1 → MONEDA 2</span>
        <h2>Staking de tu granja</h2>
        {!staking?.enabled ? <><p>El staking todavía está deshabilitado mientras se terminan de verificar las reglas económicas de la aplicación de referencia.</p><p className="note">No se aplican tasas ni bloqueos inventados. Cuando se aprueben, se configurarán desde el servidor.</p></> :
          <>
            <div className="balances">
              <article className="balance seed"><span>🌰</span><div><small>Capital en staking</small><strong>{staking.principal.toFixed(2)}</strong><p>Moneda 1</p></div></article>
              <article className="balance gc"><span>💧</span><div><small>Recompensas pendientes</small><strong>{staking.accruedRewards.toFixed(8)}</strong><p>Moneda 2</p></div></article>
            </div>
            <p className="note">Tasa configurada: {(staking.rewardRateBps / 100).toFixed(2)}% anual · Plazo de bloqueo: {staking.lockSeconds ? duration(staking.lockSeconds) : "sin bloqueo"}.</p>
            {staking.principal === 0 ? <div className="plant-row"><input aria-label="Cantidad de Moneda 1 para staking" type="number" min="1" step="1" value={stakeAmount} onChange={event => setStakeAmount(event.target.value)} /><button className="primary" disabled={stakingBusy} onClick={() => stakingAction("stake")}>Depositar Moneda 1</button></div> :
              <button className="secondary" disabled={stakingBusy || !staking.canUnstake} onClick={() => stakingAction("unstake")}>{staking.canUnstake ? "Retirar capital" : "Capital bloqueado"}</button>}
            <button className="plot-action" disabled={stakingBusy || staking.accruedRewards <= 0} onClick={() => stakingAction("claim")}>Cobrar recompensas</button>
          </>}
      </section> :
      tab === "Mercado" ? <section className="content placeholder">
        <span className="eyebrow">VENTA DE PRODUCCIÓN</span>
        <h2>Mercado de cosechas</h2>
        <p>Las cosechas se guardan primero en tu inventario. Al venderlas recibís Moneda 3. El valor por unidad es provisional y queda fijado al momento de cosechar.</p>
        {Object.keys(inventoryByCrop).length ? <div className="inventory-list">
          {Object.entries(inventoryByCrop).map(([cropId, item]) => <article className="plot" key={cropId}>
            <div className="plot-info"><div><strong>{item.cropName}</strong><span>{item.quantity} unidad(es) disponibles</span></div><b>{item.saleValue} Moneda 3</b></div>
            <button className="primary" disabled={stakingBusy} onClick={() => sellCrop(cropId, item.quantity)}>Vender toda la cosecha</button>
          </article>)}
        </div> : <p className="note">Todavía no tenés cosechas para vender. Cuando una parcela esté lista, cosechala y aparecerá aquí.</p>}
        <p className="note">Moneda 3 disponible: {farm?.balances.FRUIT.toFixed(2) ?? "—"}</p>
        <h3>Historial de cosechas y ventas</h3>
        {farm?.transactions?.length ? <ul className="admin-audit">{farm.transactions.slice(-12).reverse().map((entry, index) => <li key={`${entry.occurredAt}-${index}`}><strong>{entry.type === "harvest" ? `Cosecha: ${entry.cropName ?? entry.cropId}` : `Venta: ${entry.cropName ?? entry.cropId}`}</strong><small>{entry.quantity} unidad(es) · {entry.type === "sale" ? `+${entry.proceeds ?? 0} Moneda 3` : `${entry.unitSaleValue ?? 0} Moneda 3 por unidad al vender`} · {new Date(entry.occurredAt).toLocaleString()}</small></li>)}</ul> : <p className="note">Todavía no hay movimientos registrados.</p>}
      </section> :
      tab === "Granja" ? <section className="content">
        <div className="section-heading"><div><span className="eyebrow">PRODUCCIÓN EN TIEMPO REAL</span><h2>Mis parcelas</h2></div><span className="pill">{farm?.plots.length ?? 0} parcelas</span></div>
        <div className="farm-grid">{farm?.plots.map(plot => {
          const crop = crops.find(item => item.id === plot.cropId);
          const occupied = Boolean(plot.cropId);
          return <article className="plot" key={plot.id}>
            <div className="crop-visual">{!occupied ? "🟫" : plot.cropId === "tomato" ? "🍅" : plot.cropId === "strawberry" ? "🍓" : "🌾"}</div>
            <div className="plot-info"><div><strong>Parcela {plot.id}</strong><span>{occupied ? crop?.name ?? plot.cropName : "Terreno libre"}</span></div><b>{occupied ? `${plot.progress ?? 0}%` : "—"}</b></div>
            <div className="progress"><i style={{ width: `${plot.progress ?? 0}%` }}/></div>
            {occupied ? <><small className="plot-status">{plot.ready ? "Lista para cosechar" : `Tiempo restante: ${duration(plot.remainingSeconds)}`}</small>
              <div className="action-row">
                {plot.ready ? <button className="plot-action" disabled={busyPlot === plot.id} onClick={() => act(plot.id,"harvest")}>Cosechar</button> :
                  <><button className="plot-action" disabled={busyPlot === plot.id || plot.watered} onClick={() => act(plot.id,"water")}>💧 Regar</button><button className="plot-action" disabled={busyPlot === plot.id || plot.weeded} onClick={() => act(plot.id,"weed")}>🌿 Desmalezar</button><button className="plot-action" disabled={busyPlot === plot.id || plot.pestTreated} onClick={() => act(plot.id,"pesticide")}>🧴 Plagas</button></>}
              </div>
            </> : <div className="plant-row"><select aria-label={`Semilla para parcela ${plot.id}`} id={`crop-${plot.id}`}>{crops.filter(c => c.enabled).map(c => <option key={c.id} value={c.id}>{c.name} · {c.seedCost} Moneda 1</option>)}</select><button className="plot-action" disabled={busyPlot === plot.id} onClick={() => { const el = document.getElementById(`crop-${plot.id}`) as HTMLSelectElement | null; act(plot.id,"plant",el?.value); }}>Plantar</button></div>}
          </article>;
        })}</div>
        <p className="note">{auth.demo ? "Modo demostración local: balances ficticios, no son tokens transferibles." : "Cuenta vinculada a tu wallet. Los balances siguen siendo valores de prueba, no tokens transferibles."}</p>
      </section> : <section className="content placeholder"><span className="eyebrow">MÓDULO EN CONSTRUCCIÓN</span><h2>{tab}</h2><p>Este módulo se habilitará después de completar persistencia, autenticación y reglas económicas auditables.</p><button className="secondary" onClick={() => setTab("Granja")}>Volver a la granja</button></section>}
    <footer>Granja · Prototipo de desarrollo · World Chain</footer>
  </main>;
}
