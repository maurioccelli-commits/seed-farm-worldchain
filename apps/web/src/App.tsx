import { useCallback, useEffect, useState } from "react";
import { MiniKit } from "@worldcoin/minikit-js";

type Plot = {
  id: number; cropId: string | null; cropName?: string; status: string;
  progress?: number; ready?: boolean; remainingSeconds?: number;
  watered: boolean; weeded: boolean; pestTreated: boolean;
};
type Farm = {
  ownerId: string;
  balances: { SEED: number; GC: number; FRUIT: number };
  plots: Plot[];
};
type Crop = { id: string; name: string; seedCost: number; growSeconds: number; fruitReward: number };
const API = import.meta.env.VITE_API_URL ?? "";
const OWNER_ID = "demo-player";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options, headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) }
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
  const [crops, setCrops] = useState<Crop[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyPlot, setBusyPlot] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const [nextFarm, config] = await Promise.all([
      request<Farm>(`/api/farm/${OWNER_ID}`),
      request<{ crops: Crop[] }>("/api/game/config")
    ]);
    setFarm(nextFarm);
    setCrops(config.crops);
  }, []);

  useEffect(() => {
    refresh().catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (farm?.plots.some(plot => plot.cropId)) refresh().catch(() => undefined);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [farm, refresh]);

  async function act(plotId: number, action: string, cropId?: string) {
    setBusyPlot(plotId); setError(""); setNotice("");
    try {
      const updated = await request<Farm>(`/api/farm/${OWNER_ID}/plots/${plotId}/actions`, {
        method: "POST", body: JSON.stringify({ action, cropId })
      });
      setFarm(updated);
      setNotice(action === "plant" ? "¡Semilla plantada!" : action === "harvest" ? "¡Cosecha acreditada en FRUIT!" : "Mantenimiento aplicado.");
    } catch (e) { setError(e instanceof Error ? e.message : "Error inesperado"); }
    finally { setBusyPlot(null); }
  }

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">🌱</span><div><strong>SEED FARM</strong><small>Tu granja en World Chain</small></div></div>
      <button className="wallet" onClick={() => setTab("Billetera")}>{MiniKit.isInstalled() ? "World App · acceso pendiente" : "Web · modo demostración"}</button>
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
      <article className="balance seed"><span>🌰</span><div><small>SEED</small><strong>{farm?.balances.SEED.toFixed(2) ?? "—"}</strong><p>Compra de semillas y staking</p></div></article>
      <article className="balance gc"><span>💧</span><div><small>GC</small><strong>{farm?.balances.GC.toFixed(2) ?? "—"}</strong><p>Agua y herramientas</p></div></article>
      <article className="balance fruit"><span>🍓</span><div><small>FRUIT</small><strong>{farm?.balances.FRUIT.toFixed(2) ?? "—"}</strong><p>Frutos cosechados</p></div></article>
    </section>
    <nav className="tabs">{["Granja", "Semillas", "Staking", "Mercado", "Billetera"].map(item => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
    {error && <div className="alert error" role="alert">{error}</div>}
    {notice && <div className="alert success" role="status">{notice}</div>}
    {loading ? <section className="content"><p>Cargando tu granja…</p></section> :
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
            </> : <div className="plant-row"><select aria-label={`Semilla para parcela ${plot.id}`} id={`crop-${plot.id}`}>{crops.map(c => <option key={c.id} value={c.id}>{c.name} · {c.seedCost} SEED</option>)}</select><button className="plot-action" disabled={busyPlot === plot.id} onClick={() => { const el = document.getElementById(`crop-${plot.id}`) as HTMLSelectElement | null; act(plot.id,"plant",el?.value); }}>Plantar</button></div>}
          </article>;
        })}</div>
        <p className="note">Prototipo: cuenta de demostración y balances ficticios. No representan tokens transferibles; la autenticación de jugadores aún no está habilitada.</p>
      </section> : <section className="content placeholder"><span className="eyebrow">MÓDULO EN CONSTRUCCIÓN</span><h2>{tab}</h2><p>Este módulo se habilitará después de completar persistencia, autenticación y reglas económicas auditables.</p><button className="secondary" onClick={() => setTab("Granja")}>Volver a la granja</button></section>}
    <footer>Seed Farm · Prototipo de desarrollo · World Chain</footer>
  </main>;
}
