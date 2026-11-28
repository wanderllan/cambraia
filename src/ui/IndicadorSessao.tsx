// src/ui/IndicadorSessao.tsx
"use client";

type EstadoSessao = "inativa" | "salvando" | "salva" | "erro";

type Props = {
  estado: EstadoSessao;
  salvoEm: string | null;
  temPrancha: boolean;
  onSalvarAgora: () => void;
  onDescartar: () => void;
};

const COR: Record<EstadoSessao, string> = {
  inativa: "bg-neutral-600",
  salvando: "bg-amber-400",
  salva: "bg-emerald-500",
  erro: "bg-red-500",
};

const TEXTO: Record<EstadoSessao, string> = {
  inativa: "Sem sessão salva",
  salvando: "Salvando…",
  salva: "Salvo no navegador",
  erro: "Não foi possível salvar",
};

export default function IndicadorSessao({
  estado,
  salvoEm,
  temPrancha,
  onSalvarAgora,
  onDescartar,
}: Props) {
  return (
    <div className="flex items-center gap-2 text-[11px] text-neutral-400">
      <span className={`h-2 w-2 shrink-0 rounded-full ${COR[estado]}`} />
      {/* O horário exato fica no title: formatar data na tela exigiria
          fuso e locale, que no Next.js podem divergir entre servidor e
          navegador e causar erro de hidratação. */}
      <span title={salvoEm ?? undefined}>{TEXTO[estado]}</span>

      {temPrancha && (
        <>
          <button
            type="button"
            onClick={onSalvarAgora}
            className="rounded border border-white/15 px-2 py-0.5 text-[10px] hover:bg-white/5"
          >
            Salvar agora
          </button>
          <button
            type="button"
            onClick={onDescartar}
            className="rounded border border-white/15 px-2 py-0.5 text-[10px] text-neutral-400 hover:text-red-400"
          >
            Descartar
          </button>
        </>
      )}
    </div>
  );
}