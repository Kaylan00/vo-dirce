import { GoogleGenAI } from "@google/genai";

const MODELO = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const MODELO_VOZ = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
const VOZ = process.env.GEMINI_VOZ || "Gacrux";

let cliente: GoogleGenAI | null = null;

export function temGemini(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

function ai(): GoogleGenAI {
  if (!cliente) cliente = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return cliente;
}

export type Turno = { papel: "user" | "model"; texto: string };

export async function conversar(sistema: string, historico: Turno[]): Promise<string> {
  const resp = await ai().models.generateContent({
    model: MODELO,
    contents: historico.map((t) => ({ role: t.papel, parts: [{ text: t.texto }] })),
    config: { systemInstruction: sistema, temperature: 1 },
  });
  return (resp.text || "").trim();
}

export async function gerarJSON<T>(
  sistema: string,
  texto: string,
  schema: Record<string, unknown>,
  imagem?: { mimeType: string; base64: string },
): Promise<T> {
  const parts: Array<Record<string, unknown>> = [];
  if (imagem) parts.push({ inlineData: { mimeType: imagem.mimeType, data: imagem.base64 } });
  parts.push({ text: texto });
  const resp = await ai().models.generateContent({
    model: MODELO,
    contents: [{ role: "user", parts }],
    config: {
      systemInstruction: sistema,
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      temperature: 0.2,
    },
  });
  return JSON.parse(resp.text || "{}") as T;
}

/** Gera a fala da Vó e devolve um WAV em base64 (PCM 16 bits, 24 kHz, mono). */
export async function falar(texto: string): Promise<string | null> {
  if (!temGemini()) return null;
  const resp = await ai().models.generateContent({
    model: MODELO_VOZ,
    contents: [
      {
        role: "user",
        parts: [
          {
            text:
              "Leia em português do Brasil, com voz de uma senhora de 78 anos do interior, carinhosa, " +
              "falando devagar e com calma: " + texto,
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOZ } } },
    },
  });
  const dado = resp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
  if (!dado) return null;
  return pcmParaWav(dado);
}

function pcmParaWav(base64Pcm: string, taxa = 24000): string {
  const pcm = Buffer.from(base64Pcm, "base64");
  const cab = Buffer.alloc(44);
  cab.write("RIFF", 0);
  cab.writeUInt32LE(36 + pcm.length, 4);
  cab.write("WAVE", 8);
  cab.write("fmt ", 12);
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(1, 20);
  cab.writeUInt16LE(1, 22);
  cab.writeUInt32LE(taxa, 24);
  cab.writeUInt32LE(taxa * 2, 28);
  cab.writeUInt16LE(2, 32);
  cab.writeUInt16LE(16, 34);
  cab.write("data", 36);
  cab.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([cab, pcm]).toString("base64");
}
