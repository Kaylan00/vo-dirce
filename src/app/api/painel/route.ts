import { NextResponse } from "next/server";
import { eventos, mascarar, placar, ultimos } from "@/lib/caderneta";
import { temGemini } from "@/lib/gemini";
import { temFirecrawl } from "@/lib/neto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [p, ev, it] = await Promise.all([placar(), eventos(), ultimos()]);
  return NextResponse.json({
    placar: p,
    eventos: ev,
    itens: it.map((i) => ({ ...i, exibicao: mascarar(i) })),
    status: { gemini: temGemini(), firecrawl: temFirecrawl(), memoria: !process.env.UPSTASH_REDIS_REST_URL },
  });
}
