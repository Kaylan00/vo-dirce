import Firecrawl from "@mendable/firecrawl-js";
import { lerPix, type Pix } from "./sinais";

/** O neto da Vó: um agente com a Firecrawl que abre o que o golpista manda e monta a prova. */

export type Dossie = {
  url: string;
  dominio: string;
  investigado: boolean;
  printBase64?: string;
  printUrl?: string;
  titulo?: string;
  marcaImitada?: string;
  siteOficialProvavel?: string;
  preco?: string;
  precoOriginal?: string;
  soPix?: boolean;
  temContagemRegressiva?: boolean;
  cnpjNoRodape?: string;
  sinais: string[];
  reclamacoes: { titulo: string; url: string }[];
  pix?: Pix;
  nivel: "falso" | "suspeito" | "sem sinais";
  aviso?: string;
};

const SCHEMA = {
  type: "object",
  properties: {
    marca_imitada: { type: "string", description: "Loja, banco, empresa ou órgão que a página tenta imitar. Vazio se for uma marca própria." },
    site_oficial_provavel: { type: "string", description: "Domínio oficial da marca imitada, se der pra saber." },
    produto_ou_servico: { type: "string" },
    preco: { type: "string" },
    preco_original: { type: "string" },
    so_aceita_pix: { type: "boolean" },
    tem_contagem_regressiva_ou_estoque_acabando: { type: "boolean" },
    cnpj_no_rodape: { type: "string" },
    pede_senha_codigo_ou_dados_bancarios: { type: "boolean" },
    sinais_de_golpe: { type: "array", items: { type: "string" }, description: "Sinais concretos de golpe vistos na página, em português simples, frases curtas." },
    chave_pix_ou_copia_e_cola: { type: "string" },
  },
};

type Extracao = {
  marca_imitada?: string;
  site_oficial_provavel?: string;
  produto_ou_servico?: string;
  preco?: string;
  preco_original?: string;
  so_aceita_pix?: boolean;
  tem_contagem_regressiva_ou_estoque_acabando?: boolean;
  cnpj_no_rodape?: string;
  pede_senha_codigo_ou_dados_bancarios?: boolean;
  sinais_de_golpe?: string[];
  chave_pix_ou_copia_e_cola?: string;
};

export function temFirecrawl(): boolean {
  return Boolean(process.env.FIRECRAWL_API_KEY);
}

function fc(): Firecrawl {
  return new Firecrawl({ apiKey: process.env.FIRECRAWL_API_KEY as string });
}

function dominioDe(url: string): string {
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const TLD_RUIM = /\.(shop|store|online|site|xyz|top|vip|click|link|cc|buzz|monster|sbs|cfd)$/i;

export async function investigar(urlBruta: string): Promise<Dossie> {
  const url = urlBruta.startsWith("http") ? urlBruta : `https://${urlBruta}`;
  const dominio = dominioDe(url);
  const sinaisDominio: string[] = [];
  if (TLD_RUIM.test(dominio)) sinaisDominio.push(`Endereço terminado em .${dominio.split(".").pop()}, muito usado em loja falsa.`);
  if (/(promo|oferta|natal|black|desconto|liquida|premio|resgate|beneficio|atualiza)/i.test(dominio)) sinaisDominio.push("O endereço mistura nome de marca com palavra de promoção.");
  if ((dominio.match(/-/g) || []).length >= 2) sinaisDominio.push("Endereço cheio de hífens, jeito comum de imitar site de marca.");

  if (!temFirecrawl()) {
    return {
      url, dominio, investigado: false, sinais: sinaisDominio, reclamacoes: [],
      nivel: sinaisDominio.length ? "suspeito" : "sem sinais",
      aviso: "A Firecrawl está sem chave, então o neto só olhou o endereço.",
    };
  }

  const cliente = fc();
  const [pagina, busca] = await Promise.allSettled([
    cliente.scrape(url, {
      formats: [
        "markdown",
        { type: "screenshot", viewport: { width: 1280, height: 860 } },
        { type: "json", schema: SCHEMA, prompt: "Você é um perito em golpes na internet no Brasil. Analise esta página e preencha os campos." },
      ],
      onlyMainContent: false,
      timeout: 45000,
      blockAds: true,
    }),
    cliente.search(`"${dominio}" golpe OR reclamação OR fraude`, { limit: 5 }),
  ]);

  const d: Dossie = { url, dominio, investigado: true, sinais: [...sinaisDominio], reclamacoes: [], nivel: "sem sinais" };

  if (pagina.status === "fulfilled") {
    const doc = pagina.value;
    const j = (doc.json || {}) as Extracao;
    d.titulo = doc.metadata?.title as string | undefined;
    if (doc.screenshot?.startsWith("data:")) d.printBase64 = doc.screenshot;
    else if (doc.screenshot) d.printUrl = doc.screenshot;
    d.marcaImitada = j.marca_imitada || undefined;
    d.siteOficialProvavel = j.site_oficial_provavel || undefined;
    d.preco = j.preco || undefined;
    d.precoOriginal = j.preco_original || undefined;
    d.soPix = j.so_aceita_pix;
    d.temContagemRegressiva = j.tem_contagem_regressiva_ou_estoque_acabando;
    d.cnpjNoRodape = j.cnpj_no_rodape || undefined;
    for (const s of j.sinais_de_golpe || []) d.sinais.push(s);
    if (j.so_aceita_pix) d.sinais.push("Só aceita pagamento no Pix.");
    if (j.tem_contagem_regressiva_ou_estoque_acabando) d.sinais.push("Contagem regressiva ou \"últimas unidades\" pra apressar.");
    if (j.pede_senha_codigo_ou_dados_bancarios) d.sinais.push("Pede senha, código ou dado do banco.");
    if (j.marca_imitada && j.site_oficial_provavel && !dominio.endsWith(dominioDe(j.site_oficial_provavel))) {
      d.sinais.push(`Usa o nome de ${j.marca_imitada}, mas não está no site oficial (${dominioDe(j.site_oficial_provavel)}).`);
    }
    const md = doc.markdown || "";
    const reBr = /000201[0-9A-Za-z.\-\/:@ _*]{20,400}?6304[0-9A-F]{4}/;
    const br = (j.chave_pix_ou_copia_e_cola || "").match(reBr) || md.match(reBr);
    if (br) d.pix = lerPix(br[0]);
  } else {
    d.aviso = "O site não abriu pro neto. Às vezes golpista derruba a página assim que é denunciado.";
  }

  if (busca.status === "fulfilled") {
    const web = (busca.value.web || []) as Array<{ url?: string; title?: string; metadata?: { title?: string; sourceURL?: string } }>;
    d.reclamacoes = web
      .map((w) => ({ titulo: w.title || w.metadata?.title || "", url: w.url || w.metadata?.sourceURL || "" }))
      .filter((w) => w.url && !w.url.includes(dominio))
      .slice(0, 4);
    if (d.reclamacoes.length) d.sinais.push(`${d.reclamacoes.length} resultado(s) na web falando desse endereço junto com golpe ou reclamação.`);
  }

  d.sinais = [...new Set(d.sinais)];
  d.nivel = d.sinais.length >= 3 ? "falso" : d.sinais.length >= 1 ? "suspeito" : "sem sinais";
  return d;
}

export async function procurarVitimas(termo: string): Promise<{ titulo: string; url: string }[]> {
  if (!temFirecrawl()) return [];
  try {
    const r = await fc().search(`"${termo}" golpe`, { limit: 5 });
    const web = (r.web || []) as Array<{ url?: string; title?: string }>;
    return web.filter((w) => w.url).map((w) => ({ titulo: w.title || "", url: w.url as string })).slice(0, 4);
  } catch {
    return [];
  }
}
