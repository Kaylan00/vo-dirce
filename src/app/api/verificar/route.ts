import { NextResponse } from "next/server";
import { analisar } from "@/lib/vo";
import { investigar, type Dossie } from "@/lib/neto";
import { lerPix } from "@/lib/sinais";
import { anotar, consultar, registrar, somar, type Item } from "@/lib/caderneta";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const corpo = (await req.json().catch(() => ({}))) as { texto?: string; imagem?: string; investigar?: boolean };
  const texto = (corpo.texto || "").slice(0, 4000);
  let imagem: { mimeType: string; base64: string } | undefined;
  if (corpo.imagem?.startsWith("data:")) {
    const m = corpo.imagem.match(/^data:([^;]+);base64,(.+)$/);
    if (m) imagem = { mimeType: m[1], base64: m[2] };
  }
  if (!texto && !imagem) return NextResponse.json({ erro: "Mande o texto da mensagem ou um print." }, { status: 400 });

  const analise = await analisar(texto, imagem);
  const ex = analise.extraidos;

  const naCaderneta: Array<{ chave: string; item: Item }> = [];
  for (const k of [...ex.telefones, ...ex.chavesPix, ...ex.links].slice(0, 6)) {
    const item = await consultar(k);
    if (item) naCaderneta.push({ chave: k, item });
  }

  let dossies: Dossie[] = [];
  if (corpo.investigar !== false && ex.links.length) {
    dossies = await Promise.all(ex.links.slice(0, 2).map((l) => investigar(l)));
    await somar("sitesInvestigados", dossies.length);
  }
  const pix = ex.pixCopiaECola.map((p) => lerPix(p));

  const ehGolpe = analise.veredito === "golpe" || dossies.some((d) => d.nivel === "falso") || naCaderneta.length > 0;
  if (ehGolpe) {
    await somar("golpesBarrados", 1);
    for (const k of [...ex.telefones, ...ex.chavesPix, ...ex.links].slice(0, 6)) await registrar(k, String(analise.tipo));
    await anotar(`Golpe barrado antes do Pix: ${analise.tipo}.`);
  }

  return NextResponse.json({ analise, dossies, pix, naCaderneta, ehGolpe });
}
