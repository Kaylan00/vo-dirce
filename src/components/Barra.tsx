import Link from "next/link";

const LINKS = [
  { href: "/verificar", texto: "Pergunta pra Vó" },
  { href: "/golpista", texto: "Seja o golpista" },
  { href: "/painel", texto: "Painel" },
];

export default function Barra({ atual }: { atual: string }) {
  return (
    <header className="barra">
      <div className="wrap">
        <a className="logo" href="/" aria-label="Vó Dirce, início">
          <svg width="34" height="20" viewBox="0 0 34 20" aria-hidden="true"><path d="M2 8c6-6 14-6 20-2s8 2 10 0c-4 7-12 8-18 4S6 7 2 8z" fill="#376C8B" /><path d="M2 15c6-5 14-5 20-1.5s8 1.5 10 0c-4 6-12 6.5-18 3S6 14 2 15z" fill="#2FA869" /></svg>
          <span>Vó Dirce</span>
        </a>
        <nav aria-label="Telas">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={atual === l.href ? "page" : undefined}>{l.texto}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
