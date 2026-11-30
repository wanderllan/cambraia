// src/ui/AvisoLegal.tsx
"use client";

// Aviso de consentimento exibido no modo "criar conta".
//
// Os links abrem em NOVA ABA de propósito: a gravação automática espera 1,2 s
// depois da última alteração, e sair da página pela mesma aba poderia
// descartar um ajuste recém-feito antes de ele ir para o disco.

import Link from "next/link";

export default function AvisoLegal() {
  return (
    <p className="mt-2 text-[10px] leading-relaxed text-neutral-500">
      Ao criar conta, você declara ter lido e concordado com os{" "}
      <Link
        href="/termos"
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#e0a377] underline decoration-[#e0a377]/40 hover:decoration-[#e0a377]"
      >
        Termos de Uso
      </Link>{" "}
      e a{" "}
      <Link
        href="/privacidade"
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#e0a377] underline decoration-[#e0a377]/40 hover:decoration-[#e0a377]"
      >
        Política de Privacidade
      </Link>
      .
    </p>
  );
}