import { NextResponse } from "next/server";
import { iscaResponder, type Fala } from "@/lib/vo";
import { extrair, lerPix } from "@/lib/sinais";
import { investigar } from "@/lib/neto";
import { anotar, registrar, somar } from "@/lib/caderneta";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const corpo = (await req.json().catch(() => ({}))) as { conversa?: Fala[]; segundosDesdeUltima?: number; investigar?: boolean };
  const conversa = (corpo.conversa || []).slice(-30).map((f) => ({ de: f.de === "vo" ? "vo" : "golpista", texto: String(f.texto || "").slice(0, 1500) })) as Fala[];
  const ultima = conversa[conversa.length - 1];
  const resposta = await iscaResponder(conversa);

  if (conversa.filter((f) => f.de === "golpista").length === 1) await somar("conversasIsca", 1);
  const seg = Math.min(Math.max(Number(corpo.segundosDesdeUltima) || 0, 0), 1800);
  if (seg) await somar("segundosRoubados", seg);

  const achados: { chaves: string[]; links: string[]; pix: ReturnType<typeof lerPix>[] } = { chaves: [], links: [], pix: [] };
  let dossie = null;
  if (ultima?.de === "golpista") {
    const ex = extrair(ultima.texto);
    achados.chaves = [...ex.chavesPix, ...ex.telefones];
    achados.links = ex.links;
    achados.pix = ex.pixCopiaECola.map((p) => lerPix(p));
    for (const k of [...achados.chaves, ...achados.links]) await registrar(k, "conversa com a Vó Isca");
    for (const p of achados.pix) if (p.chave) await registrar(p.chave, "conversa com a Vó Isca");
    if (achados.chaves.length || achados.pix.length) await anotar("A Vó Isca arrancou uma chave Pix do golpista e marcou na caderneta.");
    if (corpo.investigar !== false && ex.links[0]) {
      dossie = await investigar(ex.links[0]);
      await somar("sitesInvestigados", 1);
      await anotar(`O neto investigou ${dossie.dominio}: ${dossie.nivel}.`);
    }
  }
  return NextResponse.json({ resposta: resposta.texto, usouIA: resposta.usouIA, achados, dossie });
}
