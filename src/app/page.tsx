// src/app/page.tsx
"use client";

import { useState } from "react";
import type { ChangeEvent } from "react";
import { abrirArquivoDeImagem } from "@/formats/imagem";
import { criarPranchaDeImagem } from "@/core/prancha";
import type { Prancha } from "@/core/prancha";
import Palco from "@/canvas/Palco";

export default function Home() {
  const [prancha, setPrancha] = useState<Prancha | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [abrindo, setAbrindo] = useState(false);

  async function aoEscolherArquivo(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;

    setErro(null);
    setAbrindo(true);

    const resultado = await abrirArquivoDeImagem(arquivo);
    setAbrindo(false);

    // Permite abrir o MESMO arquivo duas vezes seguidas.
    // Sem esta linha, o navegador não dispara o evento na segunda vez.
    evento.target.value = "";

    if (!resultado.ok) {
      setErro(resultado.motivo);
      return;
    }

    // Libera a imagem anterior da memória antes de guardar a nova.
    bitmap?.close();

    setBitmap(resultado.bitmap);
    setPrancha(
      criarPranchaDeImagem(resultado.nome, resultado.largura, resultado.altura)
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col bg-[#141417] text-neutral-200">
      <header className="flex items-center gap-4 border-b border-white/10 px-4 py-3">
        <span className="text-sm font-semibold tracking-wide text-[#c98a5e]">
          CAMBRAIA
        </span>

        <label className="cursor-pointer rounded border border-white/15 px-3 py-1.5 text-sm hover:bg-white/5">
          Abrir imagem
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp"
            onChange={aoEscolherArquivo}
            className="hidden"
          />
        </label>

        {abrindo && <span className="text-xs text-neutral-400">Abrindo…</span>}

        {prancha && (
          <span className="ml-auto truncate text-xs text-neutral-400">
            {prancha.nome} · {prancha.largura}×{prancha.altura} px
          </span>
        )}
      </header>

      {erro && (
        <div className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {erro}
        </div>
      )}

      <Palco bitmap={bitmap} />
    </div>
  );
}