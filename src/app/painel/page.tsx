"use client";
import { useEffect, useState } from "react";
import Barra from "@/components/Barra";

type Painel = {
  placar: { segundosRoubados: number; golpesBarrados: number; chavesMarcadas: number; sitesInvestigados: number; conversasIsca: number; consultas: number };
  eventos: { quando: number; texto: string }[];
  itens: { chave: string; exibicao: string; tipo: string; golpe: string; denuncias: number; ultima: number }[];
  status: { gemini: boolean; firecrawl: boolean; memoria: boolean };
};

function horas(s: number): string {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h}h${String(m).padStart(2, "0")}`;
}
function ha(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return `há ${Math.round(s / 86400)} dias`;
}

export default function PainelPage() {
  const [d, setD] = useState<Painel | null>(null);
  const [q, setQ] = useState("");
  const [busca, setBusca] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const puxar = () => fetch("/api/painel", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (vivo) setD(j); }).catch(() => {});
    puxar();
    const t = setInterval(puxar, 4000);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  async function consultar() {
    if (!q.trim()) return;
    const r = await fetch(`/api/caderneta?q=${encodeURIComponent(q)}`).then((x) => x.json());
    setBusca(r.item ? `Denunciado ${r.item.denuncias} vez(es). Golpe: ${r.item.golpe}. Última vez ${ha(r.item.ultima)}.` : "Nada na caderneta. Isso não garante que é seguro: na dúvida, pergunte pra Vó.");
  }

  const p = d?.placar;
  const numeros = p ? [
    { n: horas(p.segundosRoubados), r: "roubadas de golpista" },
    { n: String(p.golpesBarrados), r: "golpes barrados antes do Pix" },
    { n: String(p.chavesMarcadas), r: "chaves, números e links marcados" },
    { n: String(p.sitesInvestigados), r: "sites investigados pelo neto" },
    { n: String(p.conversasIsca), r: "golpistas enrolados pela Vó" },
  ] : [];

  return (
    <>
      <Barra atual="/painel" />
      <main className="wrap">
        <section className="topo-pagina">
          <span className="etiqueta">Ao vivo</span>
          <h1>O placar da Vó</h1>
          <p>Tudo que a Vó fez desde que entrou no ar. Atualiza sozinho a cada 4 segundos.</p>
          {d && (
            <div className="status">
              <span className={d.status.gemini ? "on" : ""}>IA do Gemini {d.status.gemini ? "ligada" : "no modo reserva"}</span>
              <span className={d.status.firecrawl ? "on" : ""}>Neto com Firecrawl {d.status.firecrawl ? "ligado" : "sem chave"}</span>
              {d.status.memoria && <span>Placar na memória do servidor</span>}
            </div>
          )}
        </section>
        <div className="numeros">
          {numeros.map((x) => (<div className="caixa" key={x.r}><div><b>{x.n}</b><small>{x.r}</small></div></div>))}
        </div>
        <div className="duas">
          <section className="cartao bloco">
            <h2>Consultar a caderneta</h2>
            <form className="campo" onSubmit={(e) => { e.preventDefault(); consultar(); }}>
              <label htmlFor="q" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Número, chave Pix ou link</label>
              <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Número, chave Pix ou link" />
              <button className="pilula pequena" type="submit">Consultar</button>
            </form>
            {busca && <p className="resultado">{busca}</p>}
            <h3>Últimos marcados</h3>
            <ul className="lista">
              {d?.itens.map((i) => (<li key={i.chave}><span>{i.exibicao}</span><span className="golpe">{i.golpe}, {i.denuncias}x</span></li>))}
            </ul>
          </section>
          <section className="cartao bloco">
            <h2>O que aconteceu</h2>
            {d && d.eventos.length === 0 && <p className="exemplo">Nada ainda neste servidor. Use a tela Seja o golpista ou Pergunta pra Vó e volte aqui.</p>}
            <ul className="lista">{d?.eventos.map((e, i) => (<li key={i}><span>{e.texto}</span><span className="quando">{ha(e.quando)}</span></li>))}</ul>
          </section>
        </div>
      </main>
      <style>{`
        .status{display:flex;flex-wrap:wrap;gap:8px}.status span{border:1px solid var(--borda);border-radius:999px;padding:4px 12px;font-size:.78rem;color:var(--texto-2)}
        .status span.on{border-color:var(--verde);color:var(--tinta)}
        .numeros{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:16px}
        .caixa{border:1px solid var(--borda);border-radius:18px;padding:6px}
        .caixa>div{border:1px solid var(--borda);border-radius:13px;padding:16px;min-height:130px;display:flex;flex-direction:column;justify-content:flex-end}
        .caixa b{font-family:var(--f-serifa);font-weight:400;font-size:2.4rem;color:var(--tinta);line-height:1;font-variant-numeric:tabular-nums}
        .caixa small{font-size:.7rem;font-weight:500;text-transform:uppercase;margin-top:8px;color:var(--tinta)}
        .duas{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;padding-bottom:64px}
        .bloco{padding:20px;display:flex;flex-direction:column;gap:12px}.bloco h2{font-size:1.4rem}.bloco h3{font-size:1.1rem;margin-top:8px}
        .campo{display:flex;gap:8px;border:1px solid var(--borda);border-radius:999px;padding:5px 5px 5px 16px}
        .campo input{flex:1;min-width:0;border:0;outline:0;font:400 .95rem var(--f-texto);background:transparent}
        .resultado{background:var(--cinza);border-radius:12px;padding:12px 14px;font-size:.92rem;color:var(--tinta)}
        .lista{list-style:none;margin:0;padding:0}.lista li{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--borda);font-size:.9rem;animation:entra .3s}
        .lista .golpe{color:var(--vermelho);text-align:right}.lista .quando{color:var(--texto-2);white-space:nowrap}
        @media (max-width:900px){.numeros{grid-template-columns:repeat(2,minmax(0,1fr))}.duas{grid-template-columns:minmax(0,1fr)}}
      `}</style>
    </>
  );
}
