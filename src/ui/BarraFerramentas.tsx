// src/ui/BarraFerramentas.tsx
"use client";

import type { Ferramenta } from "@/canvas/Palco";

type Props = {
  ferramenta: Ferramenta;
  onFerramenta: (f: Ferramenta) => void;
  raioPincel: number;
  onRaio: (v: number) => void;
  tolerancia: number;
  onTolerancia: (v: number) => void;
  angulo: number;
  onAngulo: (v: number) => void;
  onLimparMascara: () => void;
  onInverterMascara: () => void;
  onEncaixar: () => void;
  temMascara: boolean;
  temCamada: boolean;
  calculando: boolean;
};

const BOTOES: { valor: Ferramenta; rotulo: string; dica: string }[] = [
  {
    valor: "navegar",
    rotulo: "Navegar",
    dica: "Arraste para mover a tela. A roda do mouse dá zoom em torno do cursor.",
  },
  {
    valor: "mover",
    rotulo: "Mover",
    dica: "Arraste para mover; 8 alças para redimensionar; a bolinha acima gira. Shift mantém proporção ou trava 15°, Alt desliga o ímã.",
  },
  {
    valor: "ocultar",
    rotulo: "Pincel −",
    dica: "Pinta escondendo partes da camada",
  },
  {
    valor: "revelar",
    rotulo: "Pincel +",
    dica: "Pinta trazendo de volta o que foi escondido",
  },
  {
    valor: "laco",
    rotulo: "Laço",
    dica: "Desenhe à mão livre e feche a área: o que fica dentro é apagado",
  },
  {
    valor: "retangulo",
    rotulo: "Retângulo",
    dica: "Arraste para marcar uma área retangular",
  },
  {
    valor: "varinha",
    rotulo: "Varinha",
    dica: "Clique num ponto e apague toda a região de cor parecida com ele",
  },
];

export default function BarraFerramentas({
  ferramenta,
  onFerramenta,
  raioPincel,
  onRaio,
  tolerancia,
  onTolerancia,
  angulo,
  onAngulo,
  onLimparMascara,
  onInverterMascara,
  onEncaixar,
  temMascara,
  temCamada,
  calculando,
}: Props) {
  const ehPincel = ferramenta === "ocultar" || ferramenta === "revelar";

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#17171b] px-4 py-2">
      <div className="flex flex-wrap overflow-hidden rounded border border-white/15">
        {BOTOES.map((b) => (
          <button
            key={b.valor}
            type="button"
            title={b.dica}
            onClick={() => onFerramenta(b.valor)}
            className={`px-2.5 py-1 text-[11px] ${
              ferramenta === b.valor
                ? "bg-[#c98a5e] text-[#141417]"
                : "hover:bg-white/5"
            }`}
          >
            {b.rotulo}
          </button>
        ))}
      </div>

      {ehPincel && (
        <label className="flex items-center gap-2 text-[11px] text-neutral-400">
          Pincel
          <input
            type="range"
            min={8}
            max={200}
            value={raioPincel}
            onChange={(e) => onRaio(Number(e.target.value))}
            className="h-1 w-24 accent-[#c98a5e]"
          />
          <span className="w-8 tabular-nums">{raioPincel}px</span>
        </label>
      )}

      {ferramenta === "varinha" && (
        <label className="flex items-center gap-2 text-[11px] text-neutral-400">
          Tolerância
          <input
            type="range"
            min={0}
            max={100}
            value={tolerancia}
            onChange={(e) => onTolerancia(Number(e.target.value))}
            className="h-1 w-24 accent-[#c98a5e]"
          />
          <span className="w-8 tabular-nums">{tolerancia}</span>
        </label>
      )}

      {ferramenta === "mover" && (
        <>
          <label className="flex items-center gap-2 text-[11px] text-neutral-400">
            Ângulo
            <input
              type="range"
              min={0}
              max={359}
              value={Math.round(angulo)}
              onChange={(e) => onAngulo(Number(e.target.value))}
              disabled={!temCamada}
              className="h-1 w-24 accent-[#c98a5e]"
            />
            <span className="w-9 tabular-nums text-neutral-300">
              {Math.round(angulo)}°
            </span>
          </label>

          <button
            type="button"
            onClick={() => onAngulo(0)}
            disabled={!temCamada || Math.round(angulo) === 0}
            className="rounded border border-white/15 px-2 py-1 text-[11px] hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
            title="Devolve a camada à posição original (0°)"
          >
            0°
          </button>

          <button
            type="button"
            onClick={onEncaixar}
            disabled={!temCamada}
            title="Centraliza a camada no tamanho que cabe na prancha"
            className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
          >
            Encaixar na prancha
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onInverterMascara}
        disabled={!temMascara}
        title="Troca o que está escondido pelo que está visível"
        className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
      >
        Inverter
      </button>

      <button
        type="button"
        onClick={onLimparMascara}
        disabled={!temMascara}
        className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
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