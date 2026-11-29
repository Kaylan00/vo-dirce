import { NextResponse } from "next/server";
import { falar } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const { texto } = (await req.json().catch(() => ({}))) as { texto?: string };
  if (!texto) return NextResponse.json({ erro: "Sem texto." }, { status: 400 });
  try {
    const wav = await falar(texto.slice(0, 600));
    if (!wav) return NextResponse.json({ audio: null, aviso: "Voz desligada: falta a chave do Gemini." });
    return NextResponse.json({ audio: `data:audio/wav;base64,${wav}` });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ audio: null, aviso: "A voz não saiu agora. Tente de novo." });
  }
}
