// src/ui/PainelReceita.tsx
"use client";

import { useRef } from "react";
import type { Prancha } from "@/core/prancha";
import type { Receita } from "@/core/receita";
import { descreverPasso } from "@/core/receita";

type Props = {
  prancha: Prancha;
  receita: Receita;
  onImportar: (texto: string) => void;
  onLimpar: () => void;
};

function nomeDeArquivo(prancha: Prancha): string {
  const base = prancha.nome.replace(/\.[^.]+$/, "");
  const limpo = base
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove acentos
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `receita-${limpo || "cambraia"}.json`;
}

export default function PainelReceita({
  prancha,
  receita,
  onImportar,
  onLimpar,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);

    function salvar() {
    // Se a receita chegou sem data, ela é carimbada agora — dentro do clique,
    // nunca durante a renderização.
    const paraSalvar: Receita = receita.criadaEm
      ? receita
      : { ...receita, criadaEm: new Date().toISOString() };

    // A receita é texto: 3 KB em vez de 60 MB de imagem.
    const conteudo = JSON.stringify(paraSalvar, null, 2);
    const blob = new Blob([conteudo], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = nomeDeArquivo(prancha);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Libera a memória do blob depois que o navegador iniciou o download.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function aoEscolher(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;

    // Limite de tamanho: uma receita legítima tem poucos KB.
    // Arquivo de 50 MB aqui é sinal de que não é uma receita.
    if (arquivo.size > 512 * 1024) {
      alert("Arquivo grande demais para ser uma receita (limite 512 KB).");
      return;
    }

    onImportar(await arquivo.text());
  }

  return (
    <section className="border-t border-white/10 p-3">
      <h2 className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-neutral-400">
        Receita
        <span className="text-[10px] font-normal normal-case tracking-normal text-neutral-500">
          {receita.passos.length}{" "}
          {receita.passos.length === 1 ? "passo" : "passos"}
        </span>
      </h2>

      {receita.passos.length === 0 ? (
        <p className="text-[11px] leading-relaxed text-neutral-500">
          Ainda sem passos. Cada ajuste que você fizer vira um cartão aqui e
          pode ser reaplicado em outra imagem.
        </p>
      ) : (
        <ol className="max-h-56 space-y-1 overflow-y-auto pr-1">
          {receita.passos.map((passo, indice) => {
            const camada = prancha.camadas[passo.camada];
            return (
              <li
                key={indice}
                className="flex items-start gap-2 rounded border border-white/10 bg-white/[0.02] px-2 py-1.5"
              >
                <span className="mt-[1px] w-4 shrink-0 text-right text-[10px] tabular-nums text-neutral-500">
                  {indice + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] text-neutral-200">
                    {descreverPasso(passo)}
                  </span>
                  <span className="block truncate text-[10px] text-neutral-500">
                    {camada ? camada.nome : `camada ${passo.camada + 1}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={salvar}
          disabled={receita.passos.length === 0}
          className="rounded border border-white/15 px-2 py-1 text-[11px] hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
        >
          Salvar .json
        </button>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="rounded border border-white/15 px-2 py-1 text-[11px] hover:bg-white/5"
        >
          Aplicar receita
        </button>

        <button
          type="button"
          onClick={onLimpar}
          disabled={receita.passos.length === 0}
          className="rounded border border-white/15 px-2 py-1 text-[11px] text-neutral-400 hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
        >
          Descartar
        </button>

        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          onChange={aoEscolher}
          className="hidden"
        />
      </div>
    </section>
  );
}