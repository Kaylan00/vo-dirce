"use client";
import { useRef, useState } from "react";
import Barra from "@/components/Barra";
import Dossie, { type DossieDados } from "@/components/Dossie";
import { Clipe, Play } from "@/components/Icones";
import { useVoz } from "@/components/useVoz";

type Resultado = {
  analise: { veredito: "golpe" | "suspeito" | "parece_ok"; tipo: string; motivos: string[]; respostaVo: string; perguntarFilho: boolean; usouIA: boolean };
  dossies: DossieDados[];
  pix: { chave?: string; nome?: string; cidade?: string; valor?: string }[];
  naCaderneta: { chave: string; item: { golpe: string; denuncias: number } }[];
  ehGolpe: boolean;
};

const EXEMPLOS = [
  { rotulo: "Falso filho", texto: "Oi mãe, troquei de número, salva esse. Tô precisando de um favor urgente, me responde aqui que te explico." },
  { rotulo: "Central do banco", texto: "Aqui é do setor de segurança do seu banco. Seu cartão foi clonado, uma compra de R$ 2.390 está pendente. Informe o código que chegou por SMS para cancelar." },
  { rotulo: "Loja falsa", texto: "" },
  { rotulo: "Mensagem normal", texto: "Mãe, chego aí no domingo pro almoço. Quer que eu leve alguma coisa da padaria?" },
];

const COR = { golpe: "var(--vermelho)", suspeito: "#b7791f", parece_ok: "var(--verde)" } as const;
const NOME = { golpe: "É golpe", suspeito: "Tá suspeito", parece_ok: "Parece normal" } as const;

export default function Verificar() {
  const [texto, setTexto] = useState("");
  const [imagem, setImagem] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filho, setFilho] = useState<"esperando" | "nao" | "sim" | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const { ouvir, carregando: gerandoVoz, aviso } = useVoz();

  function exemplo(i: number) {
    const e = EXEMPLOS[i];
    setTexto(e.rotulo === "Loja falsa" ? `Olha essa promoção que me mandaram, é verdade? ${location.origin}/loja-falsa-demo.html` : e.texto);
    setImagem(null);
    setRes(null);
  }

  function lerArquivo(f: File | undefined) {
    if (!f) return;
    if (f.size > 4_000_000) { setErro("O print é muito grande. Mande uma imagem de até 4 MB."); return; }
    const r = new FileReader();
    r.onload = () => setImagem(String(r.result));
    r.readAsDataURL(f);
  }

  async function perguntar() {
    if (!texto.trim() && !imagem) { setErro("Cole a mensagem estranha ou mande um print."); return; }
    setErro(null); setCarregando(true); setRes(null); setFilho(null);
    try {
      const r = await fetch("/api/verificar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto, imagem }) });
      const j = (await r.json()) as Resultado & { erro?: string };
      if (!r.ok) throw new Error(j.erro || "Falhou");
      setRes(j);
      if (j.analise.perguntarFilho) setFilho("esperando");
      ouvir("resp", j.analise.respostaVo);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu certo agora. Tente de novo.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <>
      <Barra atual="/verificar" />
      <main className="wrap">
        <section className="topo-pagina">
          <span className="etiqueta">Pra família</span>
          <h1>Pergunta pra Vó</h1>
          <p>Cole a mensagem estranha que chegou, mande o print ou conte o que disseram na ligação. A Vó responde em áudio, o neto investiga os links e tudo que for golpe vai pra caderneta.</p>
        </section>

        <div className="grade-verificar">
          <div className="cartao entrada">
            <div className="exemplos">
              <span>Testar com:</span>
              {EXEMPLOS.map((e, i) => (<button key={e.rotulo} onClick={() => exemplo(i)}>{e.rotulo}</button>))}
            </div>
            <label htmlFor="texto" className="rotulo-campo">Mensagem que chegou</label>
            <textarea id="texto" rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: Oi mãe, troquei de número..." />
            {imagem && (
              <div className="miniatura">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imagem} alt="Print enviado" />
                <button onClick={() => setImagem(null)}>Tirar o print</button>
              </div>
            )}
            <div className="acoes">
              <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => lerArquivo(e.target.files?.[0])} />
              <button className="pilula clara" onClick={() => arquivo.current?.click()}><Clipe /> Mandar print</button>
              <button className="pilula" onClick={perguntar} disabled={carregando}>{carregando ? "A Vó está olhando..." : "Perguntar pra Vó"}</button>
            </div>
            {erro && <p className="aviso">{erro}</p>}
          </div>

          <div className="saida">
            {!res && !carregando && (
              <div className="vazio cartao">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/img/avatar-dirce.jpg" alt="" />
                <p>A resposta da Vó aparece aqui. Teste com um dos exemplos ou cole uma mensagem de verdade.</p>
              </div>
            )}
            {carregando && <div className="vazio cartao"><div className="digitando"><i /><i /><i /></div><p>A Vó colocou os óculos e está lendo. Se tiver link, o neto já está abrindo.</p></div>}
            {res && (
              <>
                <div className="veredito" style={{ background: COR[res.analise.veredito] }}>
                  <b>{NOME[res.analise.veredito]}</b>
                  <span>{res.analise.tipo}</span>
                </div>
                <div className="cartao resposta-vo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/img/avatar-dirce.jpg" alt="" />
                  <div>
                    <p>{res.analise.respostaVo}</p>
                    <button className="ouvir" onClick={() => ouvir("resp", res.analise.respostaVo)} disabled={gerandoVoz === "resp"}><Play /> {gerandoVoz === "resp" ? "gerando a voz..." : "ouvir de novo"}</button>
                  </div>
                </div>
                {aviso && <p className="aviso">{aviso}</p>}
                {res.analise.motivos.length > 0 && (
                  <div className="cartao bloco">
                    <h2>Por que a Vó acha isso</h2>
                    <ul>{res.analise.motivos.map((m, i) => <li key={i}>{m}</li>)}</ul>
                  </div>
                )}
                {filho && (
                  <div className="cartao bloco filho">
                    <h2>Conferindo com o filho de verdade</h2>
                    <div className="msg vo" style={{ maxWidth: "100%" }}>Vó → número antigo do filho: &quot;Meu filho, você trocou de número? Responde SIM ou NÃO.&quot;</div>
                    {filho === "esperando" && (
                      <div className="acoes"><span className="exemplo">Na demonstração, você faz o papel do filho:</span>
                        <button className="pilula pequena" onClick={() => setFilho("nao")}>Não troquei</button>
                        <button className="pilula clara pequena" onClick={() => setFilho("sim")}>Troquei sim</button>
                      </div>
                    )}
                    {filho === "nao" && <div className="msg vo" style={{ maxWidth: "100%", background: "#fde8e6" }}>Vó → mãe: &quot;Fia, seu filho disse que NÃO trocou de número. É golpe. Não manda nada. Já avisei ele que você tá bem.&quot;</div>}
                    {filho === "sim" && <div className="msg vo" style={{ maxWidth: "100%", background: "#e5f5ec" }}>Vó → mãe: &quot;Fia, ele confirmou que trocou sim. Mesmo assim, liga pra ele antes de mandar dinheiro, tá?&quot;</div>}
                  </div>
                )}
                {res.naCaderneta.length > 0 && (
                  <div className="cartao bloco">
                    <h2>Já estava na caderneta</h2>
                    <ul>{res.naCaderneta.map((c) => <li key={c.chave}><b>{c.chave}</b>: {c.item.golpe}, denunciado {c.item.denuncias} vezes</li>)}</ul>
                  </div>
                )}
                {res.pix.filter((p) => p.chave).map((p, i) => (
                  <div className="cartao bloco" key={i}><h2>Pix lido sem pagar</h2><p>O dinheiro iria para <b>{[p.nome, p.chave, p.cidade].filter(Boolean).join(" · ")}</b>{p.valor ? `, valor R$ ${p.valor}` : ""}.</p></div>
                ))}
                {res.dossies.map((d) => <Dossie key={d.url} d={d} />)}
                {!res.analise.usouIA && <p className="aviso">Modo reserva: a análise foi feita por regras, sem a IA do Gemini.</p>}
              </>
            )}
          </div>
        </div>
      </main>
      <style>{`
        .grade-verificar{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:clamp(18px,3vw,36px);align-items:start;padding-bottom:64px}
        .entrada{padding:20px;display:flex;flex-direction:column;gap:12px}
        .exemplos{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:.84rem;color:var(--texto-2)}
        .exemplos button{border:1px solid var(--borda);background:#fff;border-radius:999px;padding:5px 12px;font:500 .8rem var(--f-texto);cursor:pointer;color:var(--tinta)}
        .exemplos button:hover{border-color:var(--azul);color:var(--azul)}
        .rotulo-campo{font-size:.8rem;font-weight:500;text-transform:uppercase;color:var(--texto-2)}
        .entrada textarea{width:100%;border:1px solid var(--borda);border-radius:14px;padding:14px;font:400 1rem var(--f-texto);color:var(--tinta);resize:vertical}
        .miniatura{display:flex;gap:12px;align-items:center}.miniatura img{width:90px;border-radius:8px;border:1px solid var(--borda)}
        .miniatura button{border:0;background:none;color:var(--vermelho);cursor:pointer;font:500 .84rem var(--f-texto)}
        .acoes{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
        .saida{display:flex;flex-direction:column;gap:14px;min-width:0}
        .vazio{padding:28px;display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;color:var(--texto-2)}
        .vazio img{width:72px;height:72px;border-radius:50%;object-fit:cover}
        .veredito{color:#fff;border-radius:18px;padding:18px 22px;display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;animation:entra .4s cubic-bezier(.16,1,.3,1)}
        .veredito b{font-family:var(--f-serifa);font-weight:700;font-size:2rem}
        .veredito span{text-transform:uppercase;font-size:.78rem;font-weight:500;opacity:.95}
        .resposta-vo{padding:16px 18px;display:flex;gap:14px;align-items:flex-start;background:var(--balao-vo);border-color:transparent}
        .resposta-vo img{width:46px;height:46px;border-radius:50%;object-fit:cover;flex:none}
        .resposta-vo p{font-size:1.02rem;color:var(--tinta)}
        .bloco{padding:18px 20px;display:flex;flex-direction:column;gap:10px}
        .bloco h2{font-size:1.3rem}.bloco ul{margin:0;padding-left:1.1em;display:grid;gap:6px}
        @media (max-width:860px){.grade-verificar{grid-template-columns:minmax(0,1fr)}}
      `}</style>
    </>
  );
}
