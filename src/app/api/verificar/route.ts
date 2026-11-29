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

  // A Vó escuta o neto: se ele provou que o site é falso, a resposta dela acompanha.
  const falso = dossies.find((d) => d.nivel === "falso");
  const suspeito = dossies.find((d) => d.nivel === "suspeito");
  if (falso) {
    analise.veredito = "golpe";
    if (["outro", "link suspeito"].includes(String(analise.tipo))) analise.tipo = "loja falsa";
    analise.motivos = [`O neto abriu ${falso.dominio} e achou ${falso.sinais.length} sinais de site falso.`, ...analise.motivos];
    if (!analise.usouIA || !/golpe|falso|falsa/i.test(analise.respostaVo)) {
      analise.respostaVo = falso.pix?.nome
        ? `Fia, o neto abriu esse site e é loja falsa. O Pix vai pra ${falso.pix.nome}, uma pessoa, e não pra empresa nenhuma. Não paga nada, viu?`
        : "Fia, o neto abriu esse site e é loja falsa. Não clica, não paga e não passa dado nenhum, viu?";
    }
  } else if (suspeito && analise.veredito === "parece_ok") {
    analise.veredito = "suspeito";
    analise.motivos = [`O neto abriu ${suspeito.dominio} e achou coisa estranha.`, ...analise.motivos];
    analise.respostaVo = "Hum, o neto abriu esse site e achou coisa esquisita. Antes de pagar, confere a loja pelo nome no Reclame Aqui e prefere cartão, fia.";
  } else if (naCaderneta.length && analise.veredito !== "golpe") {
    analise.veredito = "golpe";
    analise.motivos = [`Já tá na caderneta: denunciado ${naCaderneta[0].item.denuncias} vez(es) como ${naCaderneta[0].item.golpe}.`, ...analise.motivos];
    analise.respostaVo = "Fia, esse aí já tá na minha caderneta, outras famílias já denunciaram. Não paga nada.";
  }

  const ehGolpe = analise.veredito === "golpe" || dossies.some((d) => d.nivel === "falso") || naCaderneta.length > 0;
  if (ehGolpe) {
    await somar("golpesBarrados", 1);
    for (const k of [...ex.telefones, ...ex.chavesPix, ...ex.links].slice(0, 6)) await registrar(k, String(analise.tipo));
    await anotar(`Golpe barrado antes do Pix: ${analise.tipo}.`);
  }

  return NextResponse.json({ analise, dossies, pix, naCaderneta, ehGolpe });
}
