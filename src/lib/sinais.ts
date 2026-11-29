/** Tudo que dá pra tirar de uma mensagem sem IA: links, telefones, chaves Pix e sinais clássicos de golpe. */

export type Extraidos = {
  links: string[];
  telefones: string[];
  chavesPix: string[];
  valores: string[];
  pixCopiaECola: string[];
};

const RE_LINK = /\b((?:https?:\/\/|www\.)[^\s<>"']+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|br|net|org|shop|store|online|site|xyz|top|info|app|link|click|vip|cc|me|io)(?:\.br)?(?:\/[^\s<>"']*)?)/gi;
const RE_TEL = /(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}/g;
const RE_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const RE_CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const RE_EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g;
const RE_ALEAT = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const RE_VALOR = /R\$\s?\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\b\d{2,5}(?:,\d{2})?\s?(?:reais|conto)\b/gi;
const RE_BRCODE = /000201[0-9A-Za-z.\-\/:@ _]{20,}6304[0-9A-F]{4}/g;

function unicos(lista: string[]): string[] {
  return [...new Set(lista.map((s) => s.trim()).filter(Boolean))];
}

export function extrair(texto: string): Extraidos {
  const t = texto || "";
  const pixCopiaECola = unicos(t.match(RE_BRCODE) || []);
  const semBr = pixCopiaECola.reduce((acc, p) => acc.replace(p, " "), t);
  const links = unicos((semBr.match(RE_LINK) || []).filter((l) => !RE_EMAIL.test(l) && !/^\d/.test(l)));
  const cpfs: string[] = semBr.match(RE_CPF) || [];
  const cnpjs: string[] = semBr.match(RE_CNPJ) || [];
  const emails: string[] = semBr.match(RE_EMAIL) || [];
  const aleat: string[] = semBr.match(RE_ALEAT) || [];
  const telefones = unicos((semBr.match(RE_TEL) || []).filter((n) => n.replace(/\D/g, "").length >= 10 && !cpfs.includes(n)));
  const chavesPix = unicos([...cpfs, ...cnpjs, ...emails, ...aleat]);
  const valores = unicos(semBr.match(RE_VALOR) || []);
  return { links, telefones, chavesPix, valores, pixCopiaECola };
}

export type Pix = { chave?: string; nome?: string; cidade?: string; valor?: string; url?: string };

/** Lê um Pix copia e cola (BR Code, padrão EMV do Banco Central) sem pagar nada. */
export function lerPix(payload: string): Pix {
  const campos = tlv(payload);
  const out: Pix = {};
  const conta = campos["26"] ? tlv(campos["26"]) : {};
  if (conta["01"]) out.chave = conta["01"];
  if (conta["25"]) out.url = conta["25"];
  if (campos["59"]) out.nome = campos["59"];
  if (campos["60"]) out.cidade = campos["60"];
  if (campos["54"]) out.valor = campos["54"];
  return out;
}

function tlv(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i + 4 <= s.length) {
    const id = s.slice(i, i + 2);
    const tam = parseInt(s.slice(i + 2, i + 4), 10);
    if (Number.isNaN(tam)) break;
    out[id] = s.slice(i + 4, i + 4 + tam);
    i += 4 + tam;
  }
  return out;
}

export type TipoGolpe =
  | "falso parente"
  | "central do banco"
  | "prêmio ou taxa"
  | "loja falsa"
  | "vaga falsa"
  | "falso INSS ou governo"
  | "empréstimo falso"
  | "link suspeito"
  | "outro";

const PADROES: Array<{ tipo: TipoGolpe; re: RegExp; peso: number; motivo: string }> = [
  { tipo: "falso parente", re: /troquei de (n[uú]mero|celular|chip)|esse [eé] meu (novo|n[uú]mero)|salva (esse|meu) n[uú]mero|celular (caiu|quebrou|estragou)/i, peso: 4, motivo: "Diz que trocou de número e já puxa assunto de favor." },
  { tipo: "falso parente", re: /\b(m[aã]e|pai|v[oó]|tia)\b.*\b(pix|dinheiro|transfer|empresta|favor)/i, peso: 2, motivo: "Chama de mãe ou pai e pede dinheiro." },
  { tipo: "central do banco", re: /central (do|de) (seu )?banco|compra suspeita|cart[aã]o (foi )?(clonado|bloqueado)|setor de seguran[cç]a|token|c[oó]digo (de|que) (chegou|recebeu)/i, peso: 4, motivo: "Se passa por banco. Banco não pede código nem senha por mensagem." },
  { tipo: "prêmio ou taxa", re: /ganhou|sorteado|pr[eê]mio|taxa de (libera|entrega|desbloqueio)|resgat(e|ar) (seu|o) (pr[eê]mio|valor)/i, peso: 4, motivo: "Prêmio que você não pediu e cobra taxa pra liberar." },
  { tipo: "loja falsa", re: /\b\d{2}% (off|de desconto)|s[oó] (hoje|no pix)|[uú]ltimas unidades|frete gr[aá]tis.*pix|promo[cç][aã]o rel[aâ]mpago/i, peso: 2, motivo: "Desconto grande demais e pressa pra pagar no Pix." },
  { tipo: "vaga falsa", re: /ganhe (at[eé] )?r?\$?\s?\d+ por dia|trabalh(o|e) (de casa|home office).*(curtir|avaliar|tarefa)|renda extra.*(whats|telegram)/i, peso: 4, motivo: "Vaga que paga pra curtir ou avaliar. É o golpe da tarefa." },
  { tipo: "falso INSS ou governo", re: /\binss\b|benef[ií]cio (bloqueado|suspenso)|receita federal|cpf (irregular|bloqueado)|valores a receber|restitui[cç][aã]o/i, peso: 3, motivo: "Usa nome de órgão do governo pra assustar." },
  { tipo: "empréstimo falso", re: /empr[eé]stimo (aprovado|liberado|sem consulta)|cr[eé]dito (aprovado|liberado).*taxa/i, peso: 3, motivo: "Empréstimo fácil que pede taxa antes." },
];

const URGENCIA = /urgente|agora|r[aá]pido|hoje ainda|n[aã]o conta pra ningu[eé]m|s[oó] at[eé]|[uú]ltim[ao]/i;
const PEDE_PIX = /\bpix\b|transfer[eê]ncia|deposit|chave|copia e cola|boleto/i;

export type Veredito = "golpe" | "suspeito" | "parece_ok";

export function classificarSemIA(texto: string): { veredito: Veredito; tipo: TipoGolpe; motivos: string[]; pontos: number } {
  let pontos = 0;
  const motivos: string[] = [];
  const contagem = new Map<TipoGolpe, number>();
  for (const p of PADROES) {
    if (p.re.test(texto)) {
      pontos += p.peso;
      motivos.push(p.motivo);
      contagem.set(p.tipo, (contagem.get(p.tipo) || 0) + p.peso);
    }
  }
  if (URGENCIA.test(texto)) {
    pontos += 1;
    motivos.push("Coloca pressa pra você não pensar.");
  }
  if (PEDE_PIX.test(texto)) {
    pontos += 1;
    motivos.push("Pede Pix, transferência ou boleto.");
  }
  const ex = extrair(texto);
  if (ex.links.length) {
    pontos += 1;
    motivos.push("Manda link pra você clicar.");
  }
  if (ex.pixCopiaECola.length) {
    pontos += 2;
    motivos.push("Manda um Pix copia e cola pronto pra você pagar sem pensar.");
  }
  let tipo: TipoGolpe = "outro";
  let maior = 0;
  for (const [t, v] of contagem) if (v > maior) { maior = v; tipo = t; }
  if (tipo === "outro" && ex.links.length) tipo = "link suspeito";
  const veredito: Veredito = pontos >= 4 ? "golpe" : pontos >= 2 ? "suspeito" : "parece_ok";
  return { veredito, tipo, motivos: [...new Set(motivos)], pontos };
}
