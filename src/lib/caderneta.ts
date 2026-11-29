/**
 * A caderneta da Vó: números, chaves Pix e links que já passaram por ela, e o placar do painel.
 * Guarda no Upstash Redis quando as variáveis existem; senão, na memória do servidor (some no redeploy).
 * Nunca guarda nome de pessoa nem acusação: só o identificador, o tipo de golpe e quantas vezes apareceu.
 */

export type TipoItem = "telefone" | "pix" | "link";
export type Item = {
  chave: string;
  tipo: TipoItem;
  golpe: string;
  denuncias: number;
  ultima: number;
  possivelContaRoubada?: boolean;
};
export type Evento = { quando: number; texto: string };
export type Placar = {
  segundosRoubados: number;
  golpesBarrados: number;
  chavesMarcadas: number;
  sitesInvestigados: number;
  conversasIsca: number;
  consultas: number;
};

const SEMENTE: Item[] = [
  { chave: "27998124821", tipo: "telefone", golpe: "falso parente", denuncias: 12, ultima: Date.now() - 3 * 3600e3 },
  { chave: "11973015518", tipo: "telefone", golpe: "falso INSS ou governo", denuncias: 7, ultima: Date.now() - 26 * 3600e3 },
  { chave: "lojasbrasilar-natal.shop", tipo: "link", golpe: "loja falsa", denuncias: 31, ultima: Date.now() - 5 * 3600e3 },
  { chave: "21981440092", tipo: "telefone", golpe: "vaga falsa", denuncias: 4, ultima: Date.now() - 50 * 3600e3 },
];

const PLACAR_ZERO: Placar = { segundosRoubados: 0, golpesBarrados: 0, chavesMarcadas: 0, sitesInvestigados: 0, conversasIsca: 0, consultas: 0 };

type Mem = { itens: Map<string, Item>; placar: Placar; eventos: Evento[] };
const g = globalThis as unknown as { __caderneta?: Mem };
function mem(): Mem {
  if (!g.__caderneta) {
    g.__caderneta = { itens: new Map(SEMENTE.map((i) => [i.chave, i])), placar: { ...PLACAR_ZERO }, eventos: [] };
  }
  return g.__caderneta;
}

const URL_R = process.env.UPSTASH_REDIS_REST_URL;
const TOK_R = process.env.UPSTASH_REDIS_REST_TOKEN;
const temRedis = Boolean(URL_R && TOK_R);

async function redis(cmd: (string | number)[]): Promise<unknown> {
  const r = await fetch(URL_R as string, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOK_R}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  const j = (await r.json()) as { result?: unknown };
  return j.result;
}

export function normalizar(bruto: string): { chave: string; tipo: TipoItem } {
  const s = bruto.trim().toLowerCase();
  const digitos = s.replace(/\D/g, "");
  if (/[a-z]/.test(s) && /\./.test(s) && !/@/.test(s)) {
    const dom = s.replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
    return { chave: dom, tipo: "link" };
  }
  if (/@/.test(s) || /\*/.test(s) || /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(s) || digitos.length === 14 || /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(s)) {
    return { chave: s.replace(/\s/g, ""), tipo: "pix" };
  }
  let d = digitos;
  if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
  return { chave: d, tipo: "telefone" };
}

export async function consultar(bruto: string): Promise<Item | null> {
  const { chave } = normalizar(bruto);
  await somar("consultas", 1);
  if (temRedis) {
    const v = (await redis(["GET", `item:${chave}`])) as string | null;
    if (v) return JSON.parse(v) as Item;
    const s = SEMENTE.find((i) => i.chave === chave);
    return s || null;
  }
  return mem().itens.get(chave) || null;
}

export async function registrar(bruto: string, golpe: string, extra?: Partial<Item>): Promise<Item> {
  const { chave, tipo } = normalizar(bruto);
  let atual = temRedis
    ? (JSON.parse(((await redis(["GET", `item:${chave}`])) as string) || "null") as Item | null) || SEMENTE.find((i) => i.chave === chave) || null
    : mem().itens.get(chave) || null;
  const novo: Item = atual
    ? { ...atual, denuncias: atual.denuncias + 1, ultima: Date.now(), golpe: atual.golpe || golpe, ...extra }
    : { chave, tipo, golpe, denuncias: 1, ultima: Date.now(), ...extra };
  if (temRedis) await redis(["SET", `item:${chave}`, JSON.stringify(novo)]);
  else mem().itens.set(chave, novo);
  if (!atual) await somar("chavesMarcadas", 1);
  return novo;
}

export async function somar(campo: keyof Placar, n: number): Promise<void> {
  if (temRedis) await redis(["HINCRBY", "placar", campo, Math.round(n)]);
  else mem().placar[campo] += Math.round(n);
}

export async function placar(): Promise<Placar> {
  if (temRedis) {
    const arr = ((await redis(["HGETALL", "placar"])) as string[]) || [];
    const p: Placar = { ...PLACAR_ZERO };
    for (let i = 0; i < arr.length; i += 2) (p as Record<string, number>)[arr[i]] = Number(arr[i + 1]);
    return p;
  }
  return { ...mem().placar };
}

export async function anotar(texto: string): Promise<void> {
  const ev: Evento = { quando: Date.now(), texto };
  if (temRedis) {
    await redis(["LPUSH", "eventos", JSON.stringify(ev)]);
    await redis(["LTRIM", "eventos", 0, 39]);
  } else {
    const m = mem();
    m.eventos.unshift(ev);
    m.eventos.length = Math.min(m.eventos.length, 40);
  }
}

export async function eventos(): Promise<Evento[]> {
  if (temRedis) return (((await redis(["LRANGE", "eventos", 0, 19])) as string[]) || []).map((s) => JSON.parse(s) as Evento);
  return mem().eventos.slice(0, 20);
}

export async function ultimos(): Promise<Item[]> {
  if (temRedis) {
    const chaves = ((await redis(["KEYS", "item:*"])) as string[]) || [];
    const itens = await Promise.all(chaves.slice(0, 50).map(async (k) => JSON.parse((await redis(["GET", k])) as string) as Item));
    return [...itens, ...SEMENTE.filter((s) => !itens.find((i) => i.chave === s.chave))].sort((a, b) => b.ultima - a.ultima).slice(0, 12);
  }
  return [...mem().itens.values()].sort((a, b) => b.ultima - a.ultima).slice(0, 12);
}

export function mascarar(item: Item): string {
  if (item.tipo === "telefone" && item.chave.length >= 10) {
    const d = item.chave;
    return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4).replace(/\d(?=\d{2})/g, "•")}-${d.slice(-4)}`;
  }
  return item.chave;
}
