// src/ui/PainelCamadas.tsx
"use client";

import type { Prancha } from "@/core/prancha";
import { camadaTemAjuste } from "@/core/prancha";

type Props = {
  prancha: Prancha;
  selecionadaId: string | null;
  onSelecionar: (id: string) => void;
  onAlternarVisivel: (id: string) => void;
  onOpacidade: (id: string, valor: number) => void;
  onRemover: (id: string) => void;
};

export default function PainelCamadas({
  prancha,
  selecionadaId,
  onSelecionar,
  onAlternarVisivel,
  onOpacidade,
  onRemover,
}: Props) {
  // A camada de cima aparece primeiro na lista, como em qualquer editor.
  const deCimaParaBaixo = [...prancha.camadas].reverse();

  return (
    <section className="border-b border-white/10 p-3">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
        Camadas
      </h2>

      <ul className="space-y-1">
        {deCimaParaBaixo.map((camada) => {
          const ativa = camada.id === selecionadaId;
          return (
            <li
              key={camada.id}
              className={`rounded border px-2 py-1.5 ${
                ativa
                  ? "border-[#c98a5e]/60 bg-[#c98a5e]/10"
                  : "border-white/10 hover:bg-white/5"
              }`}
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onAlternarVisivel(camada.id)}
                  title={camada.visivel ? "Ocultar camada" : "Mostrar camada"}
                  className="w-5 text-center text-sm"
                >
                  {camada.visivel ? "◉" : "○"}
                </button>

                <button
                  type="button"
                  onClick={() => onSelecionar(camada.id)}
                  className="flex-1 truncate text-left text-xs"
                >
                  {camada.nome}
                  {camadaTemAjuste(camada) && (
                    <span className="ml-1 text-[#c98a5e]">•</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onRemover(camada.id)}
                  title="Remover camada"
                  className="text-xs text-neutral-500 hover:text-red-400"
                >
                  ✕
                </button>
              </div>

              {ativa && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[10px] uppercase text-neutral-500">
                    Opac.
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(camada.opacidade * 100)}
                    onChange={(e) =>
                      onOpacidade(camada.id, Number(e.target.value) / 100)
                    }
                    className="h-1 flex-1 accent-[#c98a5e]"
                  />
                  <span className="w-8 text-right text-[10px] text-neutral-400">
                    {Math.round(camada.opacidade * 100)}%
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}