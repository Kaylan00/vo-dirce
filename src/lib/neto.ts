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
  oficial?: boolean;
  aviso?: string;
};

const SCHEMA = {
  type: "object",
  properties: {
    marca_imitada: { type: "string", description: "A LOJA, banco, empresa ou órgão que o próprio site finge ser (pelo nome e logotipo do site), nunca a marca do produto que está à venda. Vazio se o site usa um nome próprio que não imita ninguém." },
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

/** Sites oficiais conhecidos: o neto não acusa estes (golpe imita eles, mas eles não são o golpe). */
const OFICIAIS = ["gov.br", "bb.com.br", "caixa.gov.br", "itau.com.br", "bradesco.com.br", "santander.com.br", "nubank.com.br", "inter.co", "c6bank.com.br", "picpay.com", "mercadopago.com.br", "mercadolivre.com.br", "magazineluiza.com.br", "magalu.com", "amazon.com.br", "amazon.com", "americanas.com.br", "casasbahia.com.br", "pontofrio.com.br", "shopee.com.br", "shein.com", "aliexpress.com", "correios.com.br", "apple.com", "samsung.com", "google.com", "youtube.com", "whatsapp.com", "instagram.com", "facebook.com", "netflix.com", "ifood.com.br", "uber.com", "olx.com.br", "kabum.com.br", "carrefour.com.br", "vivo.com.br", "claro.com.br", "tim.com.br", "serasa.com.br", "detran.es.gov.br"];
const ehOficial = (dominio: string, extra?: string) =>
  [...OFICIAIS, ...(extra ? [extra] : [])].some((o) => dominio === o || dominio.endsWith(`.${o}`));

function valorReais(t?: string): number | undefined {
  const m = (t || "").replace(/\s/g, "").match(/(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{2}))?/);
  return m ? Number(m[1].replace(/\./g, "")) + Number(m[2] || 0) / 100 : undefined;
}

const TLD_RUIM = /\.(shop|store|online|site|xyz|top|vip|click|link|cc|buzz|monster|sbs|cfd)$/i;

export async function investigar(urlBruta: string): Promise<Dossie> {
  const url = urlBruta.startsWith("http") ? urlBruta : `https://${urlBruta}`;
  const dominio = dominioDe(url);
  const sinaisDominio: string[] = [];
  if (TLD_RUIM.test(dominio)) sinaisDominio.push(`Endereço terminado em .${dominio.split(".").pop()}, muito usado em loja falsa.`);
  if (/(promo|oferta|natal|black|desconto|liquida|premio|resgate|beneficio|atualiza)/i.test(dominio)) sinaisDominio.push("O endereço mistura nome de marca com palavra de promoção.");
  if ((dominio.match(/-/g) || []).length >= 2) sinaisDominio.push("Endereço cheio de hífens, jeito comum de imitar site de marca.");

  if (!temFirecrawl()) return lerDireto(url, dominio, sinaisDominio);

  const cliente = fc();
  const [pagina, busca] = await Promise.allSettled([
    cliente.scrape(url, {
      formats: [
        "markdown",
        { type: "screenshot", viewport: { width: 1280, height: 860 } },
        { type: "json", schema: SCHEMA, prompt: "Você é um perito em golpes na internet no Brasil. Preencha os campos só com o que está escrito na página. Em sinais_de_golpe, liste apenas sinais concretos que você vê no texto; se a página parece de uma empresa legítima, deixe a lista vazia. Não invente." },
      ],
      onlyMainContent: false,
      timeout: 45000,
      blockAds: true,
    }),
    cliente.search(`"${dominio}" golpe OR reclamação OR fraude`, { limit: 5 }),
  ]);

  const d: Dossie = { url, dominio, investigado: true, sinais: [...sinaisDominio], reclamacoes: [], nivel: "sem sinais" };
  let oficialDaIA: string | undefined;
  let sinaisIA = 0;

  if (pagina.status === "fulfilled") {
    const doc = pagina.value;
    const j = (doc.json || {}) as Extracao;
    const md = doc.markdown || "";
    d.titulo = doc.metadata?.title as string | undefined;
    if (doc.screenshot?.startsWith("data:")) d.printBase64 = doc.screenshot;
    else if (doc.screenshot) d.printUrl = doc.screenshot;
    // Só conta como marca imitada se a marca bate com o site oficial e aparece no nome ou no endereço do próprio site
    // (evita confundir a marca do produto à venda com a loja que o site finge ser).
    const so = (x: string) => x.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
    const marcaK = so(j.marca_imitada || "");
    const oficial = j.site_oficial_provavel ? dominioDe(j.site_oficial_provavel) : "";
    const rotulo = so(oficial.split(".")[0] || "");
    const bateOficial = !!marcaK && rotulo.length >= 3 && (marcaK.includes(rotulo) || rotulo.includes(marcaK));
    const naCara = !!marcaK && (so(d.titulo || "").includes(marcaK) || so(dominio).includes(rotulo));
    const oficialExiste = oficial ? await lookup(oficial).then(() => true, () => false) : false;
    const marcaValida = bateOficial && naCara && oficialExiste;
    d.marcaImitada = marcaValida ? j.marca_imitada : undefined;
    d.siteOficialProvavel = marcaValida ? j.site_oficial_provavel : undefined;
    d.preco = j.preco || undefined;
    d.precoOriginal = j.preco_original || undefined;
    d.soPix = j.so_aceita_pix;
    d.temContagemRegressiva = j.tem_contagem_regressiva_ou_estoque_acabando;
    d.cnpjNoRodape = j.cnpj_no_rodape || undefined;
    const daIA = (j.sinais_de_golpe || []).filter((s) => !/demonstra[cç][aã]o|projeto|n[aã]o [eé] (uma loja )?(real|de verdade)|de verdade|exemplo|demo-/i.test(s) && !/copia e cola|frete|100% segur/i.test(s)).slice(0, 3);
    for (const s of daIA) d.sinais.push(s);
    sinaisIA = daIA.length;
    oficialDaIA = oficial || undefined;
    const tem = (re: RegExp) => daIA.some((s) => re.test(s));
    if (j.so_aceita_pix && !tem(/pix/i)) d.sinais.push("Só aceita pagamento no Pix.");
    if (j.tem_contagem_regressiva_ou_estoque_acabando && !tem(/contagem|regressiv|unidades|pressa/i)) d.sinais.push("Contagem regressiva ou \"últimas unidades\" pra apressar.");
    if (j.pede_senha_codigo_ou_dados_bancarios && /senha|c[oó]digo|token/i.test(md)) d.sinais.push("Pede senha, código ou dado do banco.");
    if (marcaValida && !dominio.endsWith(oficial)) {
      d.sinais.push(`Usa o nome de ${j.marca_imitada}, mas não está no site oficial (${oficial}).`);
    }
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

  // Site oficial (lista conhecida ou o domínio oficial que a própria IA apontou): não acusa.
  if (ehOficial(dominio, oficialDaIA)) {
    d.sinais = [];
    d.reclamacoes = [];
    d.marcaImitada = undefined;
    d.nivel = "sem sinais";
    d.oficial = true;
    d.aviso = `Esse é o endereço oficial (${dominio}). Golpista costuma imitar esse site com um nome parecido, então confira se está escrito certinho.`;
    return d;
  }

  // Pontos vêm de fatos que dá pra conferir; a opinião da IA vale no máximo 1 ponto.
  let pontos = sinaisDominio.length + (sinaisIA > 0 ? 1 : 0);
  if (d.soPix) pontos += 1;
  if (d.temContagemRegressiva) pontos += 1;
  const p = valorReais(d.preco), po = valorReais(d.precoOriginal);
  if (p && po && po > p && 1 - p / po >= 0.5) {
    pontos += 1;
    d.sinais = d.sinais.filter((x) => !/pre[cç]o|desconto|abaixo|barat/i.test(x));
    d.sinais.push(`${Math.round((1 - p / po) * 100)}% de desconto: de ${d.precoOriginal} por ${d.preco}.`);
  }
  if (d.pix?.nome && !/(ltda|s\.?a\.?$|\bme\b|eireli|pagamentos|bank|banco)/i.test(d.pix.nome)) {
    pontos += 2;
    d.sinais.push(`O Pix vai pra ${d.pix.nome}, uma pessoa, não pra uma empresa.`);
  }
  if (d.marcaImitada) pontos += 2;
  if (!d.cnpjNoRodape && pagina.status === "fulfilled") {
    pontos += 1;
    d.sinais.push("Não mostra CNPJ em lugar nenhum.");
  }
  if (d.reclamacoes.length) pontos += 1;
  d.sinais = [...new Set(d.sinais)];
  d.nivel = pontos >= 4 ? "falso" : pontos >= 2 ? "suspeito" : "sem sinais";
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

/* ---------- Modo sem Firecrawl: o neto abre a página sozinho (sem print) ---------- */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function ipPrivado(ip: string): boolean {
  if (isIP(ip) === 6) return /^(::1|fc|fd|fe80|::ffff:(10|127|192\.168|172\.(1[6-9]|2\d|3[01]))\.)/i.test(ip) || ip === "::";
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Só busca endereço público http(s): bloqueia localhost e rede interna (evita SSRF). */
async function enderecoSeguro(u: URL): Promise<boolean> {
  if (!/^https?:$/.test(u.protocol)) return false;
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(u.hostname)) return false;
  try {
    const ips = isIP(u.hostname) ? [{ address: u.hostname }] : await lookup(u.hostname, { all: true });
    return ips.length > 0 && ips.every((i) => !ipPrivado(i.address));
  } catch {
    return false;
  }
}

async function baixar(url: string): Promise<string | null> {
  let atual = new URL(url);
  for (let i = 0; i < 4; i++) {
    if (!(await enderecoSeguro(atual))) return null;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    try {
      const r = await fetch(atual, { redirect: "manual", signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0 (VoDirce; verificador de golpe)", Accept: "text/html" } });
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { atual = new URL(r.headers.get("location") as string, atual); continue; }
      if (!r.ok || !(r.headers.get("content-type") || "").includes("html")) return null;
      const buf = await r.arrayBuffer();
      return new TextDecoder("utf-8").decode(buf.slice(0, 1_500_000));
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }
  return null;
}

async function lerDireto(url: string, dominio: string, sinaisDominio: string[]): Promise<Dossie> {
  const d: Dossie = { url, dominio, investigado: false, sinais: [...sinaisDominio], reclamacoes: [], nivel: "sem sinais" };
  const html = await baixar(url);
  if (!html) {
    d.aviso = "O neto não conseguiu abrir a página. Às vezes golpista derruba o site assim que é denunciado.";
    d.nivel = d.sinais.length ? "suspeito" : "sem sinais";
    return d;
  }
  d.investigado = true;
  const titulo = (html.match(/<title[^>]*>([^<]{1,200})<\/title>/i) || [])[1]?.trim();
  d.titulo = titulo;
  const texto = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

  const precos = (texto.match(/R\$\s?\d{1,3}(?:\.\d{3})*,\d{2}/g) || []).map((p) => ({ p, v: Number(p.replace(/[^\d,]/g, "").replace(",", ".")) }));
  if (precos.length >= 2) {
    const ord = [...precos].sort((a, b) => a.v - b.v);
    d.preco = ord[0].p; d.precoOriginal = ord[ord.length - 1].p;
    const desc = Math.round((1 - ord[0].v / ord[ord.length - 1].v) * 100);
    if (desc >= 50) d.sinais.push(`Desconto de ${desc}%, grande demais pra ser verdade.`);
  }
  const pix = /\bpix\b/i.test(texto);
  const outros = /cart[aã]o de cr[eé]dito|boleto|parcel/i.test(texto);
  if (pix) { d.soPix = !outros; if (!outros) d.sinais.push("Só aceita pagamento no Pix."); }
  if (/termina em|acaba em|restam s[oó]|[uú]ltimas unidades|s[oó] hoje/i.test(texto)) d.sinais.push("Contagem regressiva ou \"últimas unidades\" pra apressar.");
  if (/site blindado|compra 100% segura|site seguro/i.test(texto)) d.sinais.push("Usa selo de \"site seguro\" escrito no próprio texto, sem certificação de verdade.");
  const cnpj = texto.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/);
  if (cnpj) d.cnpjNoRodape = cnpj[0]; else d.sinais.push("Não mostra CNPJ na página.");
  if (titulo) {
    const marca = titulo.split(/[|\-–:]/)[0].trim();
    const chave = marca.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (chave.length >= 4 && dominio.replace(/[^a-z0-9]/g, "").includes(chave) && dominio.replace(/\.(com|br|net|shop|store|online|site)/g, "").length > chave.length + 3) {
      d.marcaImitada = marca;
      d.sinais.push(`Usa o nome ${marca} num endereço com palavras a mais, jeito comum de imitar a loja oficial.`);
    }
  }
  const br = texto.match(/000201[0-9A-Za-z.\-\/:@ _*]{20,400}?6304[0-9A-F]{4}/);
  if (br) { d.pix = lerPix(br[0]); if (d.pix.nome) d.sinais.push(`O Pix vai pra ${d.pix.nome}, não pra uma empresa.`); }
  d.sinais = [...new Set(d.sinais)];
  d.nivel = d.sinais.length >= 3 ? "falso" : d.sinais.length >= 1 ? "suspeito" : "sem sinais";
  d.aviso = "O neto abriu a página sozinho (sem a Firecrawl, então sem print e sem busca de reclamações).";
  return d;
}
