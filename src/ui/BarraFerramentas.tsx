// src/ui/BarraFerramentas.tsx
"use client";

// Trilha vertical de 48 px. Só glifos, sem texto fixo: o rótulo vem no
// title ao passar o mouse. A largura liberada vai para o palco, que é onde
// a imagem precisa de espaço — foi por isso que esta barra saiu do topo.
//
// Os controles com slider NÃO moram aqui: eles abrem num painel flutuante
// sobre o palco (PainelFerramenta), ancorados à esquerda, perto da
// ferramenta que o olho acabou de clicar.

import type { Ferramenta } from "@/canvas/Palco";

type Props = {
  ferramenta: Ferramenta;
  onFerramenta: (f: Ferramenta) => void;
  onInverterMascara: () => void;
  onLimparMascara: () => void;
  temMascara: boolean;
  calculando: boolean;
};

interface Item {
  valor: Ferramenta;
  glifo: string;
  // Segundo sinal desenhado no canto: os dois pincéis compartilham o mesmo
  // círculo e se distinguem pelo +/−. Sem isso o usuário não saberia qual
  // dos dois está ativo.
  sinal?: string;
  rotulo: string;
  dica: string;
}

const BOTOES: Item[] = [
  {
    valor: "navegar",
    glifo: "✋",
    rotulo: "Navegar",
    dica: "Arraste para mover a tela. A roda do mouse dá zoom em torno do cursor.",
  },
  {
    valor: "mover",
    glifo: "↔",
    rotulo: "Mover",
    dica: "Arraste para mover; 8 alças para redimensionar; a bolinha acima gira. Shift mantém proporção ou trava 15°, Alt desliga o ímã.",
  },
  {
    valor: "ocultar",
    glifo: "◯",
    sinal: "−",
    rotulo: "Pincel −",
    dica: "Pinta escondendo partes da camada",
  },
  {
    valor: "revelar",
    glifo: "◯",
    sinal: "+",
    rotulo: "Pincel +",
    dica: "Pinta trazendo de volta o que foi escondido",
  },
  {
    valor: "laco",
    glifo: "✎",
    rotulo: "Laço",
    dica: "Desenhe à mão livre e feche a área: o que fica dentro é apagado",
  },
  {
    valor: "retangulo",
    glifo: "▭",
    rotulo: "Retângulo",
    dica: "Arraste para marcar uma área retangular",
  },
  {
    valor: "varinha",
    glifo: "✦",
    rotulo: "Varinha",
    dica: "Clique num ponto e apague toda a região de cor parecida com ele",
  },
];

export default function BarraFerramentas({
  ferramenta,
  onFerramenta,
  onInverterMascara,
  onLimparMascara,
  temMascara,
  calculando,
}: Props) {
  return (
    <div className="flex w-12 shrink-0 flex-col gap-1 border-r border-white/10 bg-[#17171b] px-1 py-1.5">
      {BOTOES.map((b) => {
        const ativo = ferramenta === b.valor;

        return (
          <button
            key={b.valor}
            type="button"
            title={b.rotulo}
            aria-label={b.rotulo}
            aria-pressed={ativo}
            onClick={() => onFerramenta(b.valor)}
            className={`relative flex h-9 w-10 items-center justify-center rounded text-[15px] leading-none ${
              ativo
                ? "bg-[#c98a5e] text-[#141417]"
                : "text-neutral-300 hover:bg-white/10"
            }`}
          >
            <span aria-hidden="true">{b.glifo}</span>

            {b.sinal && (
              <span
                aria-hidden="true"
                className={`absolute bottom-0.5 right-1 text-[9px] font-bold leading-none ${
                  ativo ? "text-[#141417]" : "text-neutral-400"
                }`}
              >
                {b.sinal}
              </span>
            )}
          </button>
        );
      })}

      {/* Máscara fica no rodapé porque é ação de ESTADO da camada, não de
          ferramenta. Se flutuasse junto com o painel, sumiria quando o
          usuário trocasse para Navegar. */}
      <div className="mt-auto flex flex-col gap-1 border-t border-white/10 pt-1.5">
        <button
          type="button"
          title="Inverter a máscara: troca o escondido pelo visível"
          aria-label="Inverter máscara"
          onClick={onInverterMascara}
          disabled={!temMascara}
          className="flex h-9 w-10 items-center justify-center rounded text-[15px] leading-none text-neutral-300 hover:bg-white/10 disabled:pointer-events-none disabled:opacity-25"
        >
          <span aria-hidden="true">⇄</span>
        </button>

        <button
          type="button"
          title="Limpar a máscara desta camada"
          aria-label="Limpar máscara"
          onClick={onLimparMascara}
          disabled={!temMascara}
          className="flex h-9 w-10 items-center justify-center rounded text-[15px] leading-none text-neutral-300 hover:bg-white/10 disabled:pointer-events-none disabled:opacity-25"
        >
          <span aria-hidden="true">⌫</span>
        </button>

        {/* Indicador discreto: um ponto pulsante em vez de texto, que não
            caberia em 48 px. */}
        {calculando && (
          <span
            title="Calculando nitidez…"
            className="mx-auto mb-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-[#c98a5e]"
          />
        )}
      </div>
    </div>
  );
}