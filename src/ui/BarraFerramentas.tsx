// src/ui/BarraFerramentas.tsx
"use client";

import type { Ferramenta } from "@/canvas/Palco";

type Props = {
  ferramenta: Ferramenta;
  onFerramenta: (f: Ferramenta) => void;
  raioPincel: number;
  onRaio: (v: number) => void;
  onLimparMascara: () => void;
  temMascara: boolean;
  calculando: boolean;
};

const BOTOES: { valor: Ferramenta; rotulo: string; dica: string }[] = [
  { valor: "navegar", rotulo: "Navegar", dica: "Só olhar a imagem" },
  { valor: "ocultar", rotulo: "Ocultar", dica: "Pinta escondendo partes da camada" },
  { valor: "revelar", rotulo: "Revelar", dica: "Pinta trazendo de volta o que foi escondido" },
];

export default function BarraFerramentas({
  ferramenta,
  onFerramenta,
  raioPincel,
  onRaio,
  onLimparMascara,
  temMascara,
  calculando,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#17171b] px-4 py-2">
      <div className="flex overflow-hidden rounded border border-white/15">
        {BOTOES.map((b) => (
          <button
            key={b.valor}
            type="button"
            title={b.dica}
            onClick={() => onFerramenta(b.valor)}
            className={`px-3 py-1 text-xs ${
              ferramenta === b.valor
                ? "bg-[#c98a5e] text-[#141417]"
                : "hover:bg-white/5"
            }`}
          >
            {b.rotulo}
          </button>
        ))}
      </div>

      <label className="flex items-center gap-2 text-[11px] text-neutral-400">
        Pincel
        <input
          type="range"
          min={8}
          max={200}
          value={raioPincel}
          onChange={(e) => onRaio(Number(e.target.value))}
          className="h-1 w-28 accent-[#c98a5e]"
        />
        <span className="w-8 tabular-nums">{raioPincel}px</span>
      </label>

      <button
        type="button"
        onClick={onLimparMascara}
        disabled={!temMascara}
        className="rounded border border-white/15 px-3 py-1 text-xs hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
      >
        Limpar máscara
      </button>

      {calculando && (
        <span className="ml-auto text-[11px] text-neutral-400">
          calculando nitidez…
        </span>
      )}
    </div>
  );
}