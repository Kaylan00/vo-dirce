"use client";
import { useEffect, useRef, useState } from "react";
import Barra from "@/components/Barra";
import Dossie, { type DossieDados } from "@/components/Dossie";
import { Enviar, Play } from "@/components/Icones";
import { useVoz } from "@/components/useVoz";

type Msg = { id: string; de: "golpista" | "vo"; texto: string; hora: string };
type Achados = { chaves: string[]; links: string[]; pix: { chave?: string; nome?: string; cidade?: string; valor?: string }[] };

const ROTEIROS = [
  "Oi vó, sou eu, troquei de número. Salva esse. Preciso de um Pix urgente, depois te explico.",
  "Aqui é da central de segurança do seu banco. Identificamos uma compra suspeita de R$ 2.390. Me passa o código que chegou por SMS.",
  "Parabéns! A senhora foi sorteada e ganhou R$ 5.000. Só falta pagar a taxa de liberação de R$ 89 no Pix.",
  "Vó, faz o Pix pra essa chave: golpista.demo@exemplo.invalid no nome de J S OLIVEIRA, R$ 1.800.",
];

function relogio(seg: number): string {
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
  return h ? `${h}h${String(m).padStart(2, "0")}` : `${m}min${String(s).padStart(2, "0")}`;
}

export default function Golpista() {
  const [msgs, setMsgs] = useState<Msg[]>([{ id: "v0", de: "vo", texto: "Alô? Quem fala? Meu neto disse que é pra eu responder por aqui.", hora: "agora" }]);
  const [texto, setTexto] = useState("");
  const [esperando, setEsperando] = useState(false);
  const [inicio, setInicio] = useState<number | null>(null);
  const [agora, setAgora] = useState(Date.now());
  const [ultimaEnvio, setUltimaEnvio] = useState<number | null>(null);
  const [achados, setAchados] = useState<Achados>({ chaves: [], links: [], pix: [] });
  const [dossie, setDossie] = useState<DossieDados | null>(null);
  const [reserva, setReserva] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const { ouvir, carregando, aviso } = useVoz();

  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { fim.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, esperando]);

  const segundos = inicio ? Math.floor((agora - inicio) / 1000) : 0;

  async function enviar(conteudo: string) {
    const t = conteudo.trim();
    if (!t || esperando) return;
    const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const nova: Msg = { id: `g${Date.now()}`, de: "golpista", texto: t, hora };
    const conversa = [...msgs, nova];
    setMsgs(conversa);
    setTexto("");
    setEsperando(true);
    if (!inicio) setInicio(Date.now());
    const seg = ultimaEnvio ? Math.round((Date.now() - ultimaEnvio) / 1000) : 0;
    setUltimaEnvio(Date.now());
    try {
      const [r] = await Promise.all([
        fetch("/api/isca", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversa: conversa.map(({ de, texto }) => ({ de, texto })), segundosDesdeUltima: seg }),
        }).then((x) => x.json() as Promise<{ resposta: string; usouIA: boolean; achados: Achados; dossie: DossieDados | null }>),
        new Promise((ok) => setTimeout(ok, 1600 + Math.random() * 1600)),
      ]);
      setReserva(!r.usouIA);
      setMsgs((m) => [...m, { id: `v${Date.now()}`, de: "vo", texto: r.resposta, hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) }]);
      if (r.achados) setAchados((a) => ({ chaves: [...new Set([...a.chaves, ...r.achados.chaves])], links: [...new Set([...a.links, ...r.achados.links])], pix: [...a.pix, ...r.achados.pix] }));
      if (r.dossie) setDossie(r.dossie);
    } catch {
      setMsgs((m) => [...m, { id: `v${Date.now()}`, de: "vo", texto: "A internet daqui caiu, meu filho. Manda de novo?", hora: "agora" }]);
    } finally {
      setEsperando(false);
    }
  }

  return (
    <>
      <Barra atual="/golpista" />
      <main className="wrap">
        <section className="topo-pagina">
          <span className="etiqueta">Você é o golpista</span>
          <h1>Tente enganar a Vó</h1>
          <p>Escreva como um golpista escreveria, ou use um roteiro pronto. A Vó responde com IA, nunca paga nada e anota tudo que você manda. Se mandar um link ou uma chave Pix, o neto investiga na hora.</p>
        </section>
        <div className="grade-golpista">
          <div className="celular">
            <div className="tela">
              <div className="topo-chat">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/img/avatar-dirce.jpg" alt="" />
                <div><b>Vó Dirce</b><small>{esperando ? "digitando..." : "online"}</small></div>
              </div>
              <div className="conversa" aria-live="polite">
                {msgs.map((m) => (
                  <div key={m.id} className={`msg ${m.de === "golpista" ? "minha" : "vo"}`}>
                    {m.texto}
                    {m.de === "vo" && m.id !== "v0" && (
                      <div><button className="ouvir" onClick={() => ouvir(m.id, m.texto)} disabled={carregando === m.id}><Play /> {carregando === m.id ? "gerando a voz..." : "ouvir a Vó"}</button></div>
                    )}
                    <time>{m.hora}</time>
                  </div>
                ))}
                {esperando && <div className="digitando" aria-label="A Vó está digitando"><i /><i /><i /></div>}
                <div ref={fim} />
              </div>
              <form className="compor" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
                <label htmlFor="msg" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Mensagem pro golpe</label>
                <textarea id="msg" rows={1} value={texto} placeholder="Escreva como golpista..." onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(texto); } }} />
                <button type="submit" disabled={esperando || !texto.trim()} aria-label="Enviar"><Enviar /></button>
              </form>
            </div>
          </div>

          <aside className="lado">
            <div className="placar-golpista cartao">
              <span>Tempo que você perdeu com a Vó</span>
              <b>{relogio(segundos)}</b>
              <small>{msgs.filter((m) => m.de === "golpista").length} mensagens suas, nenhum real recebido</small>
            </div>
            <div className="cartao bloco">
              <h2>Roteiros de golpe</h2>
              <div className="roteiros">
                {ROTEIROS.map((r) => (<button key={r} className="roteiro" onClick={() => enviar(r)} disabled={esperando}>{r}</button>))}
                <button className="roteiro" disabled={esperando} onClick={() => enviar(`Vó, olha essa promoção que achei pra senhora: ${location.origin}/loja-falsa-demo.html`)}>Mandar o link de uma loja falsa (página de demonstração)</button>
              </div>
            </div>
            <div className="cartao bloco">
              <h2>O que a Vó arrancou de você</h2>
              {achados.chaves.length + achados.links.length + achados.pix.length === 0 ? (
                <p className="exemplo">Ainda nada. Mande uma chave Pix, um telefone ou um link.</p>
              ) : (
                <ul className="lista-achados">
                  {achados.chaves.map((c) => <li key={c}>Chave ou telefone <b>{c}</b> marcado na caderneta</li>)}
                  {achados.links.map((l) => <li key={l}>Link <b>{l}</b> enviado pro neto</li>)}
                  {achados.pix.map((p, i) => <li key={i}>Pix lido sem pagar: <b>{[p.nome, p.chave].filter(Boolean).join(" · ")}</b></li>)}
                </ul>
              )}
            </div>
            {dossie && <Dossie d={dossie} />}
            {(aviso || reserva) && <p className="aviso">{aviso || "A Vó está no modo reserva (sem a chave do Gemini): as respostas são de um roteiro pronto."}</p>}
          </aside>
        </div>
      </main>
      <style>{`
        .grade-golpista{display:grid;grid-template-columns:minmax(0,400px) minmax(0,1fr);gap:clamp(20px,4vw,48px);align-items:start;padding-bottom:64px}
        .grade-golpista .celular{justify-self:center}
        .lado{display:flex;flex-direction:column;gap:14px;min-width:0}
        .placar-golpista{padding:18px 20px;display:flex;flex-direction:column;gap:2px}
        .placar-golpista span{font-size:.8rem;text-transform:uppercase;font-weight:500;color:var(--texto-2)}
        .placar-golpista b{font-family:var(--f-serifa);font-weight:400;font-size:2.8rem;color:var(--vermelho);line-height:1.1;font-variant-numeric:tabular-nums}
        .placar-golpista small{color:var(--texto-2)}
        .bloco{padding:18px 20px;display:flex;flex-direction:column;gap:12px}
        .bloco h2{font-size:1.35rem}
        .roteiros{display:flex;flex-direction:column;gap:8px}
        .roteiro{text-align:left;border:1px solid var(--borda);background:#fff;border-radius:14px;padding:11px 14px;font:400 .88rem var(--f-texto);color:var(--tinta);cursor:pointer;transition:border-color .2s}
        .roteiro:hover{border-color:var(--azul)}
        .roteiro:disabled{opacity:.5;cursor:wait}
        .lista-achados{margin:0;padding-left:1.1em;display:grid;gap:6px;font-size:.9rem}
        .lista-achados b{color:var(--vermelho);font-weight:600;overflow-wrap:anywhere}
        @media (max-width:860px){.grade-golpista{grid-template-columns:minmax(0,1fr)}}
      `}</style>
    </>
  );
}
