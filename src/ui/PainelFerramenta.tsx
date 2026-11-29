// src/ui/PainelFerramenta.tsx
"use client";

// Painel flutuante com os controles da ferramenta ativa.
// Vive FORA do Palco: assim a roda do mouse sobre um slider não dá zoom na
// imagem. É a razão pela qual ele não foi feito dentro do canvas.
//
// Retorna null quando a ferramenta não tem controle nenhum (Navegar, Laço,
// Retângulo). Quem abre e fecha é o page.tsx; este componente só decide se
// há o que mostrar.

import { useEffect } from "react";
import type { Ferramenta } from "@/canvas/Palco";

type Props = {
  ferramenta: Ferramenta;
  raioPincel: number;
  onRaio: (v: number) => void;
  tolerancia: number;
  onTolerancia: (v: number) => void;
  angulo: number;
  onAngulo: (v: number) => void;
  onFerramenta: (f: Ferramenta) => void;
  onEncaixar: () => void;
  temCamada: boolean;
  onFechar: () => void;
};

export function ferramentaTemControles(f: Ferramenta): boolean {
  return f === "ocultar" || f === "revelar" || f === "varinha" || f === "mover";
}

const TITULO: Partial<Record<Ferramenta, string>> = {
  ocultar: "Pincel −",
  revelar: "Pincel +",
  varinha: "Varinha",
  mover: "Mover",
};

export default function PainelFerramenta({
  ferramenta,
  raioPincel,
  onRaio,
  tolerancia,
  onTolerancia,
  angulo,
  onAngulo,
  onFerramenta,
  onEncaixar,
  temCamada,
  onFechar,
}: Props) {
  // Esc fecha o painel. onFechar é recriado a cada render do page.tsx,
  // então o ouvinte é reassinado — custo irrelevante e nenhum estado preso.
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") onFechar();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  if (!ferramentaTemControles(ferramenta)) return null;

  const rotulo = TITULO[ferramenta] ?? "Ferramenta";

  return (
    <div className="absolute left-2 top-2 z-20 w-56 rounded border border-white/15 bg-[#1b1b20]/97 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between border-b border-white/10 px-2 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
          {rotulo}
        </span>
        <button
          type="button"
          onClick={onFechar}
          title="Fechar (Esc)"
          className="rounded px-1 text-[13px] leading-none text-neutral-500 hover:bg-white/10 hover:text-neutral-200"
        >
          ×
        </button>
      </div>

      <div className="flex flex-col gap-2 px-2 py-2">
        {(ferramenta === "ocultar" || ferramenta === "revelar") && (
          <>
            {/* Troca de modo sem voltar à trilha: é a ação mais frequente de
                quem está recortando, alternar apagar e devolver. */}
            <div className="flex overflow-hidden rounded border border-white/15">
              <button
                type="button"
                onClick={() => onFerramenta("ocultar")}
                className={`flex-1 px-2 py-1 text-[11px] ${
                  ferramenta === "ocultar"
                    ? "bg-[#c98a5e] text-[#141417]"
                    : "text-neutral-400 hover:bg-white/5"
                }`}
              >
                − Esconder
              </button>
              <button
                type="button"
                onClick={() => onFerramenta("revelar")}
                className={`flex-1 border-l border-white/15 px-2 py-1 text-[11px] ${
                  ferramenta === "revelar"
                    ? "bg-[#c98a5e] text-[#141417]"
                    : "text-neutral-400 hover:bg-white/5"
                }`}
              >
                + Revelar
              </button>
            </div>

            <label className="block">
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] text-neutral-400">Tamanho</span>
                <span className="text-[10px] tabular-nums text-neutral-300">
                  {raioPincel}px
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={200}
                value={raioPincel}
                onChange={(e) => onRaio(Number(e.target.value))}
                className="mt-0.5 w-full accent-[#c98a5e]"
              />
            </label>
          </>
        )}

        {ferramenta === "varinha" && (
          <>
            <label className="block">
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] text-neutral-400">Tolerância</span>
                <span className="text-[10px] tabular-nums text-neutral-300">
                  {tolerancia}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={tolerancia}
                onChange={(e) => onTolerancia(Number(e.target.value))}
                className="mt-0.5 w-full accent-[#c98a5e]"
              />
            </label>

            <p className="text-[10px] leading-snug text-neutral-500">
              Tolerância baixa apaga só a cor exata do clique. Alta alcança
              tons próximos — cuidado, pode atravessar a borda do cabelo.
            </p>
          </>
        )}

        {ferramenta === "mover" && (
          <>
            <label className="block">
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] text-neutral-400">Ângulo</span>
                <span className="text-[10px] tabular-nums text-neutral-300">
                  {Math.round(angulo)}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={Math.round(angulo)}
                onChange={(e) => onAngulo(Number(e.target.value))}
                disabled={!temCamada}
                className="mt-0.5 w-full accent-[#c98a5e] disabled:opacity-40"
              />
            </label>

            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onAngulo(0)}
                disabled={!temCamada || Math.round(angulo) === 0}
                title="Volta a camada para 0°"
                className="flex-1 rounded border border-white/15 px-2 py-1 text-[11px] hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
              >
                0°
              </button>
              <button
                type="button"
                onClick={onEncaixar}
                disabled={!temCamada}
                title="Centraliza a camada no tamanho que cabe na prancha"
                className="flex-[1.6] rounded border border-white/15 px-2 py-1 text-[11px] leading-tight hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
              >
                Encaixar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}