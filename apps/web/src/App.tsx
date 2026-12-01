import { useState } from "react";
import { MiniKit } from "@worldcoin/minikit-js";

type Crop = { name: string; stage: string; progress: number; ready: boolean };
const initialCrops: Crop[] = [
  { name: "Tomates", stage: "Creciendo", progress: 68, ready: false },
  { name: "Fresas", stage: "Lista para cosechar", progress: 100, ready: true },
  { name: "Trigo", stage: "Creciendo", progress: 32, ready: false },
  { name: "Calabazas", stage: "Semilla plantada", progress: 8, ready: false }
];

export default function App() {
  const [tab, setTab] = useState("Granja");
  const [crops, setCrops] = useState(initialCrops);
  const [harvested, setHarvested] = useState(0);

  function harvest(index: number) {
    const crop = crops[index];
    if (!crop?.ready) return;
    setCrops(current => current.map((item, i) => i === index
      ? { ...item, stage: "Parcela cosechada", progress: 0, ready: false }
      : item));
    setHarvested(value => value + 1);
  }

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">🌱</span><div><strong>SEED FARM</strong><small>Tu granja en World Chain</small></div></div>
      <button className="wallet" onClick={() => setTab("Billetera")}>{MiniKit.isInstalled() ? "World App detectada" : "Abrir en World App"}</button>
    </header>

    <section className="hero">
      <div className="hero-copy">
        <span className="eyebrow">TU TIERRA, TU COSECHA</span>
        <h1>Un campo que<br/><em>crece contigo.</em></h1>
        <p>Cultiva, cuida tus plantas y convierte cada cosecha en FRUIT.</p>
        <button className="primary" onClick={() => setTab("Granja")}>Entrar a mi granja <span>→</span></button>
      </div>
      <div className="hero-art" role="img" aria-label="Ilustración de una granja verde">
        <div className="sun"/>
        <div className="hill hill-back"/>
        <div className="hill hill-front"/>
        <div className="field-row row-one">🌿　🌱　🌿　🌱　🌿</div>
        <div className="field-row row-two">🌱　🌿　🌱　🌿　🌱</div>
        <div className="barn">🏡</div>
      </div>
    </section>

    <section className="balances">
      <article className="balance seed"><span>🌰</span><div><small>SEED</small><strong>0.00</strong><p>Semillas y staking</p></div></article>
      <article className="balance gc"><span>💧</span><div><small>GC</small><strong>0.00</strong><p>Agua y herramientas</p></div></article>
      <article className="balance fruit"><span>🍓</span><div><small>FRUIT</small><strong>0.00</strong><p>Venta de cosechas</p></div></article>
    </section>

    <nav className="tabs">{["Granja", "Semillas", "Staking", "Mercado", "Billetera"].map(item =>
      <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>

    {tab === "Granja" ? <section className="content">
      <div className="section-heading"><div><span className="eyebrow">RESUMEN DE PRODUCCIÓN</span><h2>Mis parcelas</h2></div><span className="pill">4 parcelas</span></div>
      <div className="farm-grid">{crops.map((crop, index) => <article className="plot" key={crop.name}>
        <div className="crop-visual">{crop.name === "Tomates" ? "🍅" : crop.name === "Fresas" ? "🍓" : crop.name === "Trigo" ? "🌾" : "🎃"}</div>
        <div className="plot-info"><div><strong>{crop.name}</strong><span>{crop.stage}</span></div><b>{crop.progress}%</b></div>
        <div className="progress"><i style={{ width: crop.progress + "%" }}/></div>
        <button className="plot-action" disabled={!crop.ready} onClick={() => harvest(index)}>{crop.ready ? "Cosechar" : "En crecimiento"}</button>
      </article>)}</div>
      <p className="note">Prototipo visual: los saldos y tiempos todavía no están conectados a una billetera ni guardados en el servidor.</p>
      <div className="harvest-count">🌾 Cosechas de prueba realizadas: <strong>{harvested}</strong></div>
    </section> : <section className="content placeholder">
      <span className="eyebrow">MÓDULO EN CONSTRUCCIÓN</span><h2>{tab}</h2>
      <p>Esta sección se conectará al backend y a los contratos después de definir y probar las reglas económicas.</p>
      <button className="secondary" onClick={() => setTab("Granja")}>Volver a la granja</button>
    </section>}

    <footer>Seed Farm · Prototipo de desarrollo · World Chain</footer>
  </main>;
}
