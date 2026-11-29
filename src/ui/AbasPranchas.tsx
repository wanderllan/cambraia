// src/ui/AbasPranchas.tsx
"use client";

// Faixa de abas acima do palco. Componente sem estado: só desenha o que
// recebe e avisa quando o usuário troca, fecha ou pede uma prancha nova.
// Manter assim permite reaproveitar na versão de celular sem mudar lógica.

export interface AbaVisivel {
  id: string;
  nome: string;
  ativa: boolean;
}

type Props = {
  abas: AbaVisivel[];
  onTrocar: (id: string) => void;
  onFechar: (id: string) => void;
  onNova: () => void;
};

export default function AbasPranchas({
  abas,
  onTrocar,
  onFechar,
  onNova,
}: Props) {
  // Sem prancha nenhuma não há o que mostrar: a tela vazia do palco já
  // explica como começar.
  if (abas.length === 0) return null;

  return (
    <div className="flex items-stretch gap-1 overflow-x-auto border-b border-white/10 bg-[#17171b] px-2 pt-1">
      {abas.map((aba) => (
        <div
          key={aba.id}
          className={`flex max-w-[220px] shrink-0 items-center gap-1 rounded-t border border-b-0 px-2 py-1 text-[11px] ${
            aba.ativa
              ? "border-white/15 bg-[#141417] text-neutral-200"
              : "border-transparent text-neutral-500 hover:bg-white/5 hover:text-neutral-300"
          }`}
        >
          <button
            type="button"
            onClick={() => onTrocar(aba.id)}
            title={aba.nome}
            className="max-w-[168px] truncate text-left"
          >
            {aba.ativa ? "● " : ""}
            {aba.nome}
          </button>
          <button
            type="button"
            onClick={() => onFechar(aba.id)}
            title="Fechar esta prancha"
            className="rounded px-1 leading-none text-neutral-500 hover:bg-white/10 hover:text-red-300"
          >
            ×
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={onNova}
        title="Abrir uma nova prancha, mantendo as atuais"
        className="shrink-0 rounded-t px-2 py-1 text-[11px] text-neutral-500 hover:bg-white/5 hover:text-neutral-200"
      >
        + prancha
      </button>
    </div>
  );
}