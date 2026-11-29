import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vó Dirce",
  description: "A vó de IA que protege a família, enrola o golpista e desmonta o golpe.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Charis+SIL:ital,wght@0,400;0,700;1,400;1,700&family=Poppins:wght@400;500;600&display=swap"
        />
        <style>{`:root{--fonte-serifa:"Charis SIL";--fonte-texto:"Poppins";}`}</style>
      </head>
      <body>{children}</body>
    </html>
  );
}
