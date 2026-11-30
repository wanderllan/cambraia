// src/ui/PaginaLegal.tsx
// Desenha qualquer documento legal a partir do texto interpretado.
// Um componente só para os dois documentos: quando uma cláusula mudar,
// nenhuma tela precisa ser reescrita.

import Link from "next/link";
import { interpretar } from "@/legal/documento";
import type { DocumentoLegal } from "@/legal/documento";

type Props = { documento: DocumentoLegal };

export default function PaginaLegal({ documento }: Props) {
  const blocos = interpretar(documento.texto);

  return (
    <div className="min-h-screen bg-[#141417] px-4 py-8 text-neutral-200">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="text-xs text-neutral-500 hover:text-[#e0a377]"
          >
            ← Voltar ao Cambraia
          </Link>
          <Link
            href={documento.titulo === "Termos de Uso" ? "/privacidade" : "/termos"}
            className="text-xs text-neutral-500 hover:text-[#e0a377]"
          >
            {documento.titulo === "Termos de Uso"
              ? "Ver Política de Privacidade"
              : "Ver Termos de Uso"}
          </Link>
        </div>

        <h1 className="text-xl font-semibold text-neutral-100">
          {documento.titulo}
        </h1>
        <p className="mb-6 mt-1 text-xs text-neutral-500">
          Cambraia · Atualizado em {documento.atualizadoEm}
        </p>

        {blocos.map((bloco, i) => {
          if (bloco.tipo === "secao") {
            return (
              <h2
                key={i}
                className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wider text-[#e0a377]"
              >
                {bloco.texto}
              </h2>
            );
          }

          if (bloco.tipo === "tabela") {
            return (
              // No celular a tabela de 5 colunas não cabe. Em vez de espremer
              // o texto até ficar ilegível, ela rola na horizontal.
              <div
                key={i}
                className="my-3 overflow-x-auto rounded border border-white/10"
              >
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="bg-white/5">
                      {bloco.colunas.map((coluna, j) => (
                        <th
                          key={j}
                          className="border-b border-white/10 px-2 py-1.5 font-semibold text-neutral-300"
                        >
                          {coluna}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bloco.linhas.map((linha, j) => (
                      <tr key={j} className="align-top">
                        {linha.map((celula, k) => (
                          <td
                            key={k}
                            className="border-b border-white/5 px-2 py-1.5 text-neutral-400"
                          >
                            {celula}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          return (
            <p
              key={i}
              className="mb-2 text-[13px] leading-relaxed text-neutral-300"
            >
              {bloco.texto}
            </p>
          );
        })}

        <div className="mt-10 border-t border-white/10 pt-4">
          <Link
            href="/"
            className="text-xs text-neutral-500 hover:text-[#e0a377]"
          >
            ← Voltar ao Cambraia
          </Link>
        </div>
      </div>
    </div>
  );
}