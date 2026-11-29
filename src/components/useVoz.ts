"use client";
import { useCallback, useRef, useState } from "react";

export function useVoz() {
  const [carregando, setCarregando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const cache = useRef(new Map<string, string>());

  const ouvir = useCallback(async (id: string, texto: string) => {
    setAviso(null);
    try {
      let src = cache.current.get(texto);
      if (!src) {
        setCarregando(id);
        const r = await fetch("/api/falar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }) });
        const j = (await r.json()) as { audio?: string | null; aviso?: string };
        if (!j.audio) { setAviso(j.aviso || "A voz não saiu agora."); return; }
        src = j.audio;
        cache.current.set(texto, src);
      }
      audio.current?.pause();
      audio.current = new Audio(src);
      await audio.current.play();
    } catch {
      setAviso("Não deu pra tocar o áudio.");
    } finally {
      setCarregando(null);
    }
  }, []);

  return { ouvir, carregando, aviso };
}

