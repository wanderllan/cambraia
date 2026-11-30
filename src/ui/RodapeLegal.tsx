// src/ui/RodapeLegal.tsx
// Acesso permanente aos documentos legais.
//
// Existe porque o aviso do cadastro só aparece no modo "criar conta": quem já
// tem conta nunca encontraria os documentos. Aqui os links ficam sempre
// visíveis, em qualquer aba do painel.
//
// Abrem em NOVA ABA: a gravação automática espera 1,2 s após a última
// alteração, e sair pela mesma aba poderia descartar um ajuste recém-feito.

import Link from "next/link";

export default function RodapeLegal() {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-white/10 px-2 py-2 text-[10px] text-neutral-600">
      <Link href="/termos" target="_blank" rel="noopener noreferrer" className="hover:text-[#e0a377]">
        Termos de Uso
      </Link>
      <span aria-hidden="true">·</span>
      <Link href="/privacidade" target="_blank" rel="noopener noreferrer" className="hover:text-[#e0a377]">
        Privacidade
      </Link>
    </div>
  );
}