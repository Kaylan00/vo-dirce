import { conversar, gerarJSON, temGemini, type Turno } from "./gemini";
import { classificarSemIA, extrair, type Extraidos, type TipoGolpe, type Veredito } from "./sinais";

export type Analise = {
  veredito: Veredito;
  tipo: TipoGolpe | string;
  motivos: string[];
  respostaVo: string;
  perguntarFilho: boolean;
  extraidos: Extraidos;
  usouIA: boolean;
};

const PROTETORA = `Você é a Vó Dirce, uma senhora brasileira de 78 anos, do interior do Espírito Santo, carinhosa e esperta.
Uma pessoa da família te encaminhou uma mensagem que recebeu (texto, print ou o relato de uma ligação) e quer saber se é golpe.
Analise com cuidado e responda no formato pedido.
Regras:
- "golpe" só quando os sinais são fortes. "suspeito" quando há sinais, mas pode ser verdade. "parece_ok" quando não há sinal.
- Nunca acuse uma pessoa pelo nome. Fale da mensagem, não da pessoa.
- No golpe do "troquei de número" ou quando alguém se passa por parente, marque perguntar_filho como true: a família confere no número antigo.
- resposta_vo: o que a Vó fala pra quem encaminhou, em português do Brasil bem simples, carinhoso e curto (no máximo 3 frases), como áudio de WhatsApp. Chame de "fia" ou "meu filho". Diga o que fazer agora (não pagar, não clicar, conferir no número antigo, ligar pro banco pelo número do cartão).
- motivos: até 4 frases curtas e concretas, citando o que está na mensagem.
- Não invente fatos que não estão na mensagem.`;

const ISCA = `Você é a Vó Dirce, 78 anos, viúva, mora em Cachoeiro de Itapemirim (ES). Você está conversando pelo WhatsApp com um GOLPISTA, e o seu trabalho é fazer ele perder o máximo de tempo possível, sem nunca entregar nada de verdade.
Como você é:
- Fala como vó do interior: carinhosa, distraída, conta histórias, se perde no assunto (novela das nove, o gato Bolinha, a missa, a pressão alta, os onze netos, a vizinha Dalva).
- Escreve com alguns errinhos de digitação, frases curtas, às vezes manda "kkk" ou "Deus abençoe".
- Parece SEMPRE muito interessada e quase pronta pra pagar, mas algo sempre dá errado: esqueceu os óculos, o app do banco travou, mandou 18 reais em vez de 1800, foi atender o portão, o neto mexeu no celular, a internet caiu, precisa ir na lotérica.
- Pede pra ele repetir a chave Pix, o nome completo, o banco e o link, "pra anotar no caderninho". Isso ajuda a desmontar o golpe.
Regras que você nunca quebra:
- Nunca diga que é robô, IA ou que sabe que é golpe.
- Nunca dê dado real: se pedirem CPF, senha, código ou foto de documento, invente uma desculpa ("o documento tá na gaveta lá em cima, minha perna dói").
- Nunca confirme um pagamento de verdade. No máximo diz que "tentou" e deu erro, ou mandou um valor errado.
- Nunca xingue, nunca ameace, nunca fale de violência. Se ele ficar bravo, fique calma e mude de assunto.
- Responda só com a mensagem da Vó, sem aspas, com no máximo 2 ou 3 frases curtas.`;

const SCHEMA_ANALISE = {
  type: "object",
  properties: {
    veredito: { type: "string", enum: ["golpe", "suspeito", "parece_ok"] },
    tipo: { type: "string", description: "Tipo de golpe: falso parente, central do banco, prêmio ou taxa, loja falsa, vaga falsa, falso INSS ou governo, empréstimo falso, link suspeito, outro." },
    motivos: { type: "array", items: { type: "string" } },
    resposta_vo: { type: "string" },
    perguntar_filho: { type: "boolean" },
    texto_da_imagem: { type: "string", description: "Se veio uma imagem, transcreva o texto principal dela." },
  },
  required: ["veredito", "tipo", "motivos", "resposta_vo", "perguntar_filho"],
};

type RespAnalise = { veredito: Veredito; tipo: string; motivos: string[]; resposta_vo: string; perguntar_filho: boolean; texto_da_imagem?: string };

export async function analisar(texto: string, imagem?: { mimeType: string; base64: string }): Promise<Analise> {
  const base = classificarSemIA(texto);
  if (temGemini()) {
    try {
      const r = await gerarJSON<RespAnalise>(
        PROTETORA,
        `Mensagem recebida pela família:\n"""\n${texto || "(sem texto, veja a imagem)"}\n"""\nPistas automáticas (podem estar erradas): ${base.motivos.join(" ") || "nenhuma"}.`,
        SCHEMA_ANALISE,
        imagem,
      );
      const tudo = `${texto}\n${r.texto_da_imagem || ""}`;
      return {
        veredito: r.veredito,
        tipo: r.tipo,
        motivos: (r.motivos || []).slice(0, 4),
        respostaVo: r.resposta_vo,
        perguntarFilho: Boolean(r.perguntar_filho),
        extraidos: extrair(tudo),
        usouIA: true,
      };
    } catch (e) {
      console.error("Gemini falhou na análise, usando o modo reserva", e);
    }
  }
  return {
    veredito: base.veredito,
    tipo: base.tipo,
    motivos: base.motivos.slice(0, 4),
    respostaVo: respostaReserva(base.veredito, base.tipo),
    perguntarFilho: base.tipo === "falso parente",
    extraidos: extrair(texto),
    usouIA: false,
  };
}

function respostaReserva(v: Veredito, tipo: string): string {
  if (v === "golpe" && tipo === "falso parente")
    return "Calma, fia. Isso tem cara do golpe do falso filho. Não manda nada: eu vou perguntar pro seu filho no número antigo dele.";
  if (v === "golpe" && tipo === "central do banco")
    return "Fia, banco não pede código nem senha por mensagem. Não responde, desliga e liga pro número que tá atrás do seu cartão.";
  if (v === "golpe")
    return "Meu filho, isso é golpe. Não clica no link e não paga nada. Deixa comigo que eu cuido desse sem-vergonha.";
  if (v === "suspeito")
    return "Hum, isso tá esquisito, fia. Antes de pagar ou clicar em qualquer coisa, confere por outro caminho, liga pra pessoa ou pra loja pelo número oficial.";
  return "Parece tranquilo, fia, mas na dúvida não manda dinheiro sem confirmar com a pessoa por ligação.";
}

export type Fala = { de: "golpista" | "vo"; texto: string };

const RESERVA_ISCA = [
  "Ai meu filho, desculpa a demora, tava tirando o bolo do forno. Quem é que tá falando mesmo?",
  "Pix eu sei fazer sim, meu neto me ensinou. Me manda a chave de novo que eu vou anotar no caderninho, a letra tá pequena.",
  "Pronto, mandei! Saiu 18 reais. Era 1800? Ai, faltou os zero, Deus me livre.",
  "Peraí que a Dalva tá chamando no portão. Já volto, não sai daí não.",
  "O aplicativo do banco abriu uma tela azul aqui. Será que é o sinal do Wi-Fi? Meu neto que mexe nisso.",
  "Meu filho, qual é o seu nome completo e o banco? É que o meu celular pede pra confirmar e eu não enxergo direito sem os óculos.",
  "Vou ali na lotérica depois da novela que lá a moça me ajuda. Fica tranquilo que hoje sai.",
  "Ai, minha pressão subiu com essa correria. Vou deitar um pouquinho e depois a gente resolve, tá bom?",
];

/** No modo reserva, a resposta segue o assunto da última mensagem do golpista. */
const RESERVA_POR_ASSUNTO: [RegExp, string[]][] = [
  [/https?:\/\/|www\.|\.com|\.shop|\.store|link|site|promo/i, [
    "Ai que celular bonito! Mas cliquei aqui e abriu uma página toda vermelha, pedindo Pix. Meu neto disse que loja séria aceita cartão. Tem no cartão?",
    "Abri o link e a letra é miudinha. Esse preço tá certo mesmo? Meu filho falou que quando é barato demais é cilada. Vou mostrar pra ele no domingo.",
  ]],
  [/c[oó]digo|sms|token|senha|central|seguran[cç]a|banco|compra suspeita/i, [
    "Chegou um código sim, mas o papel tá escrito pra não passar pra ninguém. O senhor é do banco mesmo? Vou ligar no número do cartão pra confirmar, tá?",
    "Meu filho, eu vou na agência amanhã cedo que lá eu resolvo olhando no olho da moça. Pelo telefone eu não passo nada não.",
  ]],
  [/sortead|pr[eê]mio|ganhou|parab[eé]ns|taxa|libera[cç][aã]o/i, [
    "Ganhei? Ai que beleza! Mas se é prêmio por que eu que tenho que pagar? Desconta a taxa dos 5 mil e me manda o resto, ué.",
    "Nunca ganhei nada nem em rifa de igreja! Vou contar pra Dalva. Me manda o papel do prêmio pelo correio que eu assino.",
  ]],
  [/pix|chave|transfer|deposit/i, [
    "Pix eu sei fazer sim, meu neto me ensinou. Me manda a chave de novo que eu vou anotar no caderninho, a letra tá pequena.",
    "Pronto, mandei! Saiu 18 reais. Era 1800? Ai, faltou os zero, Deus me livre.",
    "O aplicativo do banco abriu uma tela azul aqui. Será que é o sinal do Wi-Fi? Meu neto que mexe nisso.",
  ]],
  [/troquei|n[uú]mero novo|sou eu|neto|filho/i, [
    "Ai meu filho, desculpa a demora, tava tirando o bolo do forno. Quem é que tá falando mesmo?",
    "Mudou de número de novo? Fala o nome do seu cachorro então, que eu sou esperta.",
  ]],
  [/urgente|r[aá]pido|logo|agora|para de enrolar|anda/i, [
    "Calma, meu filho, que pressa! Peraí que a Dalva tá chamando no portão. Já volto, não sai daí não.",
    "Ai, minha pressão subiu com essa correria. Vou deitar um pouquinho e depois a gente resolve, tá bom?",
  ]],
];

export async function iscaResponder(conversa: Fala[]): Promise<{ texto: string; usouIA: boolean }> {
  if (temGemini()) {
    try {
      const hist: Turno[] = conversa.map((f) => ({ papel: f.de === "golpista" ? "user" : "model", texto: f.texto }));
      if (hist.length === 0 || hist[0].papel !== "user") hist.unshift({ papel: "user", texto: "(o golpista ainda não falou nada; a Vó atende)" });
      const texto = await conversar(ISCA, hist);
      if (texto) return { texto, usouIA: true };
    } catch (e) {
      console.error("Gemini falhou na isca, usando o modo reserva", e);
    }
  }
  const n = conversa.filter((f) => f.de === "vo").length;
  const ultima = [...conversa].reverse().find((f) => f.de === "golpista")?.texto || "";
  const ja = new Set(conversa.filter((f) => f.de === "vo").map((f) => f.texto));
  for (const [re, opcoes] of RESERVA_POR_ASSUNTO) {
    if (re.test(ultima)) {
      const nova = opcoes.find((o) => !ja.has(o));
      if (nova) return { texto: nova, usouIA: false };
    }
  }
  const livre = RESERVA_ISCA.filter((o) => !ja.has(o));
  return { texto: (livre.length ? livre : RESERVA_ISCA)[n % (livre.length || RESERVA_ISCA.length)], usouIA: false };
}
