# Vó Dirce

**A vó que golpeia o golpista.** Uma vó de IA no WhatsApp que protege a família de golpe, enrola o golpista por horas e desmonta o golpe com a ajuda do neto, um agente com a Firecrawl.

**Vídeo (2 min):** https://youtu.be/iN5m1HlEwrI · **Site:** https://vo-dirce.vercel.app

Projeto do **Hack Brasil 2026**, trilha de **cibersegurança** (fraude e phishing). Feito por Kaylan Argollo, de Cachoeiro de Itapemirim (ES).

## O problema

O Brasil registrou 2,26 milhões de estelionatos em 2025, uns 258 por hora (Anuário Brasileiro de Segurança Pública). No Espírito Santo é uma vítima a cada 10 minutos. O conselho de sempre é "bloqueia e ignora", e o golpista sai ileso atrás da próxima vítima.

## O que a Vó faz

1. **Protege.** A família encaminha pra Vó a mensagem estranha (texto, print ou o relato de uma ligação). Ela responde em áudio, com voz de vó, se é golpe, suspeito ou normal. No golpe do "troquei de número", ela pergunta ao filho de verdade, no número antigo, antes de qualquer Pix.
2. **Enrola.** Do outro número, a Vó Isca conversa com o golpista como se fosse mais uma vítima com dinheiro na conta. Demora, se confunde, erra o Pix, conta da novela. Nunca paga nada e nunca entrega dado real. Golpe vive de taxa de conversão: cada Vó na lista do golpista deixa o golpe mais caro.
3. **Desmonta.** O neto (agente com a [Firecrawl](https://firecrawl.dev)) abre todo link que aparece, tira print da página, descobre qual marca está sendo imitada, se só aceita Pix, se tem contagem regressiva, procura reclamações na web e lê o Pix copia e cola pra mostrar pra quem o dinheiro iria, sem pagar.
4. **Guarda.** Número, chave Pix e link de golpe vão pra caderneta, que qualquer pessoa consulta antes de pagar. Aparece só quantas vezes foi denunciado e qual golpe era, sem nome e sem acusação.

## Telas

| Rota | O que é |
|---|---|
| `/` | Apresentação do projeto |
| `/verificar` | **Pergunta pra Vó**: cole a mensagem ou mande o print |
| `/golpista` | **Seja o golpista**: tente enganar a Vó (conversa com IA de verdade) |
| `/painel` | Placar ao vivo e caderneta |
| `/loja-falsa-demo.html` | Loja falsa de demonstração, pra mostrar o neto investigando |

## Como funciona por dentro

```
WhatsApp (bot/)  ─┐
Site (/verificar, /golpista) ─┼─>  API Next.js  ─┬─>  Gemini: análise, persona da Vó e voz (TTS)
                              │                  ├─>  Firecrawl: scrape com print + extração JSON + busca de reclamações
                              │                  └─>  Caderneta e placar (Upstash Redis, ou memória)
```

- `src/lib/vo.ts`: as duas personas (Protetora e Isca) e a análise da mensagem.
- `src/lib/neto.ts`: o neto investigador com a Firecrawl (`scrape` com `screenshot` e `json`, e `search`).
- `src/lib/sinais.ts`: extração de links, telefones e chaves Pix, leitura do Pix copia e cola (BR Code do Banco Central) e o modo reserva por regras.
- `src/lib/caderneta.ts`: caderneta e placar.
- `bot/whatsapp.mjs`: robô de WhatsApp com os dois modos.

Sem a chave do Gemini, a Vó funciona no **modo reserva**: análise por regras e respostas de roteiro. Sem a chave da Firecrawl, o neto abre a página sozinho (sem print), com proteção contra endereço de rede interna. O neto nunca acusa site oficial: pontua só por fato que dá pra conferir (Pix pra pessoa física, desconto acima de 50%, sem CNPJ, contagem regressiva, marca imitada).

## Rodar

```bash
npm install
cp .env.example .env.local   # coloque GEMINI_API_KEY e FIRECRAWL_API_KEY
npm run dev
```

### Robô de WhatsApp

Use um chip só pra Vó (nunca o seu número pessoal).

```bash
cd bot
npm install
echo "API_URL=https://SEU-SITE.vercel.app" > .env
echo "FAMILIA=5527999990000=5527988880000" >> .env   # mãe=filho
npm run protetora      # Vó que atende a família
npm run isca           # Vó que enrola golpista (outro chip)
```

## Cuidados

- A Vó nunca afirma golpe sem prova: são três respostas (golpe, suspeito, parece normal) e, no falso parente, quem decide é o filho de verdade.
- A caderneta não mostra nome nem acusação, porque o golpe do falso parente usa muito conta roubada de gente inocente.
- A Vó Isca manda no máximo uma mensagem por golpe confirmado e nunca sai atrás de número sem prova.
- A Vó só vê o que a pessoa manda pra ela. A LGPD permite tratar dados para prevenção de fraude.
- Personas, loja, nomes e chaves das demonstrações são inventados.

## Créditos

Fotos do Unsplash (licença gratuita). Referência visual: site da Pennant Group.
