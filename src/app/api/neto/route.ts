import { NextResponse } from "next/server";
import { investigar } from "@/lib/neto";
import { anotar, registrar, somar } from "@/lib/caderneta";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const { url } = (await req.json().catch(() => ({}))) as { url?: string };
  if (!url) return NextResponse.json({ erro: "Mande um link." }, { status: 400 });
  const d = await investigar(url);
  await somar("sitesInvestigados", 1);
  if (d.nivel === "falso") {
    await registrar(d.dominio, d.marcaImitada ? `loja falsa imitando ${d.marcaImitada}` : "site falso");
    await anotar(`O neto marcou ${d.dominio} como falso.`);
  }
  return NextResponse.json(d);
}
