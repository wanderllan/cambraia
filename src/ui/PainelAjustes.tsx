// src/ui/PainelAjustes.tsx
"use client";

import type { Ajustes, Camada } from "@/core/prancha";

type Props = {
  camada: Camada | null;
  onAjuste: (campo: keyof Ajustes, valor: number) => void;
  onZerar: () => void;
};

function Controle({
  rotulo,
  valor,
  min,
  max,
  onChange,
}: {
  rotulo: string;
  valor: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[11px] text-neutral-400">
        {rotulo}
        <span className="tabular-nums text-neutral-300">
          {min < 0 && valor > 0 ? "+" : ""}
          {valor}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={valor}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-1 w-full accent-[#c98a5e]"
      />
    </label>
  );
}

export default function PainelAjustes({ camada, onAjuste, onZerar }: Props) {
  if (!camada) {
    return (
      <section className="p-3">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Ajustes
        </h2>
        <p className="text-xs text-neutral-500">
          Selecione uma camada para ajustar.
        </p>
      </section>
    );
  }

  return (
    <section className="p-3">
      <h2 className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-neutral-400">
        Ajustes
        <button
          type="button"
          onClick={onZerar}
          className="rounded border border-white/15 px-2 py-0.5 text-[10px] font-normal normal-case tracking-normal hover:bg-white/5"
        >
          Zerar
        </button>
      </h2>

      <div className="space-y-3">
        <Controle
          rotulo="Exposição"
          min={-100}
          max={100}
          valor={camada.ajustes.exposicao}
          onChange={(v) => onAjuste("exposicao", v)}
        />
        <Controle
          rotulo="Contraste"
          min={-100}
          max={100}
          valor={camada.ajustes.contraste}
          onChange={(v) => onAjuste("contraste", v)}
        />
        <Controle
          rotulo="Saturação"
          min={-100}
          max={100}
          valor={camada.ajustes.saturacao}
          onChange={(v) => onAjuste("saturacao", v)}
        />
        <Controle
          rotulo="Nitidez"
          min={0}
          max={100}
          valor={camada.ajustes.nitidez}
          onChange={(v) => onAjuste("nitidez", v)}
        />
      </div>

      <p className="mt-3 text-[10px] leading-relaxed text-neutral-500">
        Cor e brilho não alteram os pixels. A nitidez é a única que processa a
        imagem — por isso leva um instante e some ao zerar.
      </p>
    </section>
  );
}