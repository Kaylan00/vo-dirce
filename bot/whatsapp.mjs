// Robô de WhatsApp da Vó Dirce.
//   npm run protetora  -> a Vó que atende a família (número 1)
//   npm run isca       -> a Vó que enrola golpista (número 2, outro chip)
// Na primeira vez aparece um QR code: escaneie com o WhatsApp do chip da Vó (Aparelhos conectados).
//
// Variáveis (arquivo .env nesta pasta ou no ambiente):
//   API_URL   endereço do site da Vó (ex.: https://vo-dirce.vercel.app)
//   FAMILIA   pares "numeroDaMae=numeroDoFilho" separados por vírgula, só dígitos com 55 (ex.: 5527999990000=5527988880000)
//   DEMORA_MIN, DEMORA_MAX   segundos que a Vó Isca espera antes de responder (padrão 25 e 90)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import qrcode from "qrcode-terminal";
import pkg from "whatsapp-web.js";

const { Client, LocalAuth, MessageMedia } = pkg;
const aqui = path.dirname(fileURLToPath(import.meta.url));
const envArq = path.join(aqui, ".env");
if (fs.existsSync(envArq)) {
  for (const linha of fs.readFileSync(envArq, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const ISCA = process.argv.includes("--isca");
const API = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");
const DEMORA_MIN = Number(process.env.DEMORA_MIN || 25);
const DEMORA_MAX = Number(process.env.DEMORA_MAX || 90);

const familia = new Map(); // mae -> filho
const filhoDe = new Map(); // filho -> mae
for (const par of (process.env.FAMILIA || "").split(",").map((s) => s.trim()).filter(Boolean)) {
  const [mae, filho] = par.split("=").map((s) => s.replace(/\D/g, ""));
  if (mae && filho) { familia.set(mae, filho); filhoDe.set(filho, mae); }
}

const cliente = new Client({
  authStrategy: new LocalAuth({ clientId: ISCA ? "vo-isca" : "vo-protetora", dataPath: path.join(aqui, ".wwebjs_auth") }),
  puppeteer: { headless: true, args: ["--no-sandbox"] },
});

cliente.on("qr", (qr) => {
  console.log(`\nEscaneie com o WhatsApp do chip da Vó ${ISCA ? "Isca" : "Protetora"}:`);
  qrcode.generate(qr, { small: true });
});
cliente.on("ready", () => console.log(`Vó ${ISCA ? "Isca" : "Protetora"} no ar, falando com ${API}`));
cliente.on("disconnected", (m) => console.log("Desconectou:", m));

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const numero = (id) => id.replace(/@.*/, "");

async function post(rota, corpo) {
  const r = await fetch(`${API}${rota}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  return r.json();
}

async function mandarAudio(chatId, texto) {
  try {
    const { audio } = await post("/api/falar", { texto });
    if (!audio) return;
    const b64 = audio.replace(/^data:audio\/wav;base64,/, "");
    await cliente.sendMessage(chatId, new MessageMedia("audio/wav", b64, "vo-dirce.wav"));
  } catch (e) {
    console.error("Áudio não saiu:", e.message);
  }
}

// ---------- Vó Protetora ----------
const pendentes = new Map(); // filho -> { mae, quando }

async function protetora(msg) {
  const de = numero(msg.from);

  // resposta do filho à pergunta "você trocou de número?"
  if (pendentes.has(de)) {
    const { mae } = pendentes.get(de);
    const t = (msg.body || "").toLowerCase();
    if (/\bn[aã]o\b/.test(t)) {
      pendentes.delete(de);
      await cliente.sendMessage(`${mae}@c.us`, "Fia, seu filho disse que NÃO trocou de número. É golpe. Não manda nada. Já avisei ele que você tá bem.");
      await cliente.sendMessage(msg.from, "Obrigada, meu filho. Era golpe mesmo. Sua mãe tá bem e não pagou nada.");
      return;
    }
    if (/\bsim\b/.test(t)) {
      pendentes.delete(de);
      await cliente.sendMessage(`${mae}@c.us`, "Fia, ele confirmou que trocou sim. Mesmo assim, liga pra ele antes de mandar dinheiro, tá?");
      return;
    }
  }

  let imagem;
  if (msg.hasMedia) {
    const m = await msg.downloadMedia().catch(() => null);
    if (m && m.mimetype?.startsWith("image/")) imagem = `data:${m.mimetype};base64,${m.data}`;
  }
  const texto = msg.body || "";
  if (!texto && !imagem) return;

  const chat = await msg.getChat();
  await chat.sendStateTyping();
  const r = await post("/api/verificar", { texto, imagem });
  if (!r.analise) return;
  await msg.reply(r.analise.respostaVo);
  await mandarAudio(msg.from, r.analise.respostaVo);

  for (const d of r.dossies || []) {
    if (d.nivel === "falso") await cliente.sendMessage(msg.from, `O neto olhou o link ${d.dominio}: é site falso. ${d.sinais.slice(0, 3).join(" ")}`);
  }

  const filho = familia.get(de);
  if (filho && r.analise.perguntarFilho) {
    pendentes.set(filho, { mae: de, quando: Date.now() });
    await cliente.sendMessage(`${filho}@c.us`, "Oi, aqui é a Vó Dirce. Sua mãe recebeu uma mensagem de alguém dizendo que é você com número novo. Você trocou de número? Responde SIM ou NÃO.");
  } else if (filho && r.ehGolpe) {
    await cliente.sendMessage(`${filho}@c.us`, `Aqui é a Vó Dirce. Sua mãe recebeu um golpe (${r.analise.tipo}). Já cuidei: ela não pagou nada.`);
  }
}

// ---------- Vó Isca ----------
const conversas = new Map(); // chatId -> { falas: [], ultima: number }

async function isca(msg) {
  const c = conversas.get(msg.from) || { falas: [], ultima: Date.now() };
  c.falas.push({ de: "golpista", texto: msg.body || "(mandou uma imagem)" });
  const seg = Math.round((Date.now() - c.ultima) / 1000);
  conversas.set(msg.from, c);

  const demora = (DEMORA_MIN + Math.random() * (DEMORA_MAX - DEMORA_MIN)) * 1000;
  await esperar(demora);
  const chat = await msg.getChat();
  await chat.sendStateTyping();
  const r = await post("/api/isca", { conversa: c.falas, segundosDesdeUltima: seg });
  await esperar(Math.min(8000, 1500 + (r.resposta || "").length * 60));
  await cliente.sendMessage(msg.from, r.resposta);
  c.falas.push({ de: "vo", texto: r.resposta });
  c.ultima = Date.now();
  if (c.falas.length % 6 === 0) await mandarAudio(msg.from, r.resposta);
}

cliente.on("message", async (msg) => {
  try {
    if (msg.from.endsWith("@g.us") || msg.from === "status@broadcast" || msg.fromMe) return;
    if (ISCA) await isca(msg);
    else await protetora(msg);
  } catch (e) {
    console.error("Erro ao responder:", e.message);
  }
});

cliente.initialize();
