export type DossieDados = {
  url: string; dominio: string; investigado: boolean; printBase64?: string; printUrl?: string; titulo?: string;
  marcaImitada?: string; siteOficialProvavel?: string; preco?: string; precoOriginal?: string; soPix?: boolean;
  cnpjNoRodape?: string; sinais: string[]; reclamacoes: { titulo: string; url: string }[];
  pix?: { chave?: string; nome?: string; cidade?: string; valor?: string }; nivel: "falso" | "suspeito" | "sem sinais"; oficial?: boolean; aviso?: string;
};

export default function Dossie({ d }: { d: DossieDados }) {
  const print = d.printBase64 || d.printUrl;
  const hora = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <article className="dossie">
      <header><b>Relatório do neto</b><span>{hora}</span></header>
      {print ? (
        <div className="print">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={print} alt={`Print da página ${d.dominio}`} />
          {d.nivel !== "sem sinais" && <span className="carimbo">{d.nivel === "falso" ? "FALSO" : "SUSPEITO"}</span>}
        </div>
      ) : null}
      <dl>
        <dt>Endereço</dt><dd>{d.dominio}</dd>
        {d.marcaImitada && (<><dt>O que imita</dt><dd>{d.marcaImitada}{d.siteOficialProvavel ? ` (oficial: ${d.siteOficialProvavel})` : ""}</dd></>)}
        {d.preco && (<><dt>Preço</dt><dd className="ruim">{d.preco}{d.precoOriginal ? ` (de ${d.precoOriginal})` : ""}</dd></>)}
        {d.soPix !== undefined && (<><dt>Pagamento</dt><dd className={d.soPix ? "ruim" : ""}>{d.soPix ? "Só no Pix" : "Aceita outras formas"}</dd></>)}
        {d.cnpjNoRodape && (<><dt>CNPJ no rodapé</dt><dd>{d.cnpjNoRodape}</dd></>)}
        {d.pix?.chave && (<><dt>Pix vai para</dt><dd className="ruim">{[d.pix.nome, d.pix.chave, d.pix.cidade].filter(Boolean).join(" · ")}</dd></>)}
        <dt>Veredito</dt><dd className={d.nivel === "sem sinais" ? "" : "ruim"}>{d.nivel === "falso" ? "Site falso" : d.nivel === "suspeito" ? "Suspeito" : d.oficial ? "Site oficial" : "Sem sinais claros"}</dd>
      </dl>
      {d.sinais.length > 0 && (<ul>{d.sinais.map((s, i) => <li key={i}>{s}</li>)}</ul>)}
      {d.reclamacoes.length > 0 && (
        <ul>{d.reclamacoes.map((r, i) => <li key={i}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.titulo || r.url}</a></li>)}</ul>
      )}
      <footer>{d.aviso || (d.nivel === "falso" ? "Endereço marcado na caderneta. Dossiê pronto pro banco e pra delegacia." : "Investigação feita com a Firecrawl.")}</footer>
    </article>
  );
}
