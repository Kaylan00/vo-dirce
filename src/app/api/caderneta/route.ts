import { NextResponse } from "next/server";
import { consultar, mascarar, ultimos } from "@/lib/caderneta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q");
  if (q) {
    const item = await consultar(q);
    return NextResponse.json({ item: item ? { ...item, exibicao: mascarar(item) } : null });
  }
  const lista = await ultimos();
  return NextResponse.json({ itens: lista.map((i) => ({ ...i, exibicao: mascarar(i) })) });
}
