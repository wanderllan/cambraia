// src/ui/PainelLote.tsx
"use client";

import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { Receita } from "@/core/receita";
import { DESTINOS } from "@/presets/destinos";
import type { FormatoExportacao } from "@/presets/destinos";
import { baixar, bytesLegiveis } from "@/formats/exportar";
import {
  MAX_ARQUIVOS_LOTE,
  empacotarZip,
  processarLote,
} from "@/lote/lote";
import type { ItemLote, ProgressoLote } from "@/lote/lote";

type Props = {
  receita: Receita;
};

const FORMATOS: { valor: FormatoExportacao; rotulo: string }[] = [
  { valor: "jpeg", rotulo: "JPEG" },
  { valor: "png", rotulo: "PNG" },
  { valor: "webp", rotulo: "WebP" },
];

const CORES: Record<ItemLote["status"], string> = {
  pendente: "text-neutral-500",
  processando: "text-sky-400",
  pronto: "text-emerald-400",
  falhou: "text-red-400",
};

const ROTULOS: Record<ItemLote["status"], string> = {
  pendente: "na fila",
  processando: "processando…",
  pronto: "pronto",
  falhou: "falhou",
};

export default function PainelLote({ receita }: Props) {
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [itens, setItens] = useState<ItemLote[]>([]);
  const [formato, setFormato] = useState<FormatoExportacao>("jpeg");
  const [qualidade, setQualidade] = useState(85);
  const [destinoId, setDestinoId] = useState<string>("");

  const [processando, setProcessando] = useState(false);
  const [progresso, setProgresso] = useState<ProgressoLote | null>(null);
  const [resumo, setResumo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // Ref e não estado: precisa ser lido dentro do laço assíncrono sem
  // esperar o próximo render.
  const cancelarRef = useRef(false);

  function aoEscolher(evento: ChangeEvent<HTMLInputElement>) {
    const lista = Array.from(evento.target.files ?? []);
    evento.target.value = "";
    if (lista.length === 0) return;

    setErro(null);
    setResumo(null);
    setProgresso(null);

    if (lista.length > MAX_ARQUIVOS_LOTE) {
      setErro(
        `Você escolheu ${lista.length} arquivos. O limite por lote é ${MAX_ARQUIVOS_LOTE}.`
      );
      return;
    }

    setArquivos(lista);
    setItens(
      lista.map((arquivo) => ({
        nome: arquivo.name,
        nomeSaida: "",
        status: "pendente",
      }))
    );
  }

  async function processar() {
    if (arquivos.length === 0) {
      setErro("Escolha ao menos um arquivo.");
      return;
    }

    setErro(null);
    setResumo(null);
    setProgresso({ concluidos: 0, total: arquivos.length, falhas: 0 });
    setProcessando(true);
    cancelarRef.current = false;

    const resultado = await processarLote({
      arquivos,
      receita,
      config: {
        formato,
        qualidade,
        destinoId: destinoId === "" ? null : destinoId,
      },
      aoAtualizar: (indice, item) => {
        setItens((atuais) => {
          const copia = [...atuais];
          copia[indice] = item;
          return copia;
        });
      },
      aoProgredir: setProgresso,
      deveCancelar: () => cancelarRef.current,
    });

    setProcessando(false);

    if (resultado.gerados.length > 0) {
      try {
        const zip = await empacotarZip(resultado.gerados);
        baixar(zip, `cambraia-lote-${resultado.gerados.length}.zip`);
        const partes = [
          `${resultado.gerados.length} ${
            resultado.gerados.length === 1 ? "arquivo gerado" : "arquivos gerados"
          } em um .zip.`,
        ];
        if (resultado.falhas.length > 0) {
          partes.push(
            `${resultado.falhas.length} ${
              resultado.falhas.length === 1 ? "arquivo falhou" : "arquivos falharam"
            } e não ${resultado.falhas.length === 1 ? "entrou" : "entraram"} no pacote.`
          );
        }
        if (resultado.cancelado) {
          partes.push("O lote foi cancelado antes do fim.");
        }
        setResumo(partes.join(" "));
      } catch {
        setErro("Não foi possível montar o arquivo .zip. Tente menos imagens.");
      }
    } else if (resultado.falhas.length > 0) {
      setErro("Nenhum arquivo pôde ser processado. Veja os motivos na lista.");
    } else if (resultado.cancelado) {
      setResumo("Lote cancelado antes de gerar arquivos.");
    }

    setProgresso({
      concluidos: resultado.gerados.length + resultado.falhas.length,
      total: arquivos.length,
      falhas: resultado.falhas.length,
    });
  }

  const percentual = progresso
    ? Math.round((progresso.concluidos / Math.max(1, progresso.total)) * 100)
    : 0;

  return (
    <section className="p-3">
      <h2 className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-neutral-400">
        Lote
        <span className="text-[10px] font-normal normal-case tracking-normal text-neutral-500">
          {receita.passos.length}{" "}
          {receita.passos.length === 1 ? "passo" : "passos"}
        </span>
      </h2>

      <p className="mb-3 text-[10px] leading-relaxed text-neutral-500">
        A receita da aba Receita é aplicada em todos os arquivos escolhidos.
        Com a receita vazia, o lote funciona como conversor e redimensionador.
      </p>

      <label
        className={`flex cursor-pointer items-center justify-center rounded border border-dashed border-white/20 px-3 py-3 text-[11px] text-neutral-300 hover:bg-white/5 ${
          processando ? "pointer-events-none opacity-40" : ""
        }`}
      >
        Escolher imagens (até {MAX_ARQUIVOS_LOTE})
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp"
          onChange={aoEscolher}
          className="hidden"
          disabled={processando}
        />
      </label>

      {arquivos.length > 0 && (
        <p className="mt-1 text-[10px] text-neutral-400">
          {arquivos.length}{" "}
          {arquivos.length === 1 ? "arquivo selecionado" : "arquivos selecionados"}
        </p>
      )}

      <label className="mt-3 block">
        <span className="text-[11px] text-neutral-400">Destino</span>
        <select
          value={destinoId}
          onChange={(e) => setDestinoId(e.target.value)}
          disabled={processando}
          className="mt-1 w-full rounded border border-white/15 bg-[#0f0f12] px-2 py-1 text-xs outline-none focus:border-[#c98a5e]"
        >
          <option value="">Formato livre (sem preset)</option>
          {DESTINOS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nome} — {d.nota}
            </option>
          ))}
        </select>
      </label>

      {destinoId === "" && (
        <>
          <div className="mt-2 flex overflow-hidden rounded border border-white/15">
            {FORMATOS.map((f) => (
              <button
                key={f.valor}
                type="button"
                onClick={() => setFormato(f.valor)}
                disabled={processando}
                className={`flex-1 px-2 py-1 text-[11px] ${
                  formato === f.valor
                    ? "bg-[#c98a5e] text-[#141417]"
                    : "hover:bg-white/5"
                }`}
              >
                {f.rotulo}
              </button>
            ))}
          </div>

          {formato !== "png" && (
            <label className="mt-2 block">
              <span className="flex items-center justify-between text-[11px] text-neutral-400">
                Qualidade
                <span className="tabular-nums text-neutral-300">
                  {qualidade}%
                </span>
              </span>
              <input
                type="range"
                min={30}
                max={100}
                value={qualidade}
                onChange={(e) => setQualidade(Number(e.target.value))}
                disabled={processando}
                className="mt-1 h-1 w-full accent-[#c98a5e]"
              />
            </label>
          )}
        </>
      )}

      {!processando ? (
        <button
          type="button"
          onClick={processar}
          disabled={arquivos.length === 0}
          className="mt-3 w-full rounded border border-[#c98a5e]/60 bg-[#c98a5e]/15 px-3 py-1.5 text-xs text-[#e0a377] hover:bg-[#c98a5e]/25 disabled:pointer-events-none disabled:opacity-40"
        >
          Processar lote
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            cancelarRef.current = true;
          }}
          className="mt-3 w-full rounded border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/20"
        >
          Cancelar
        </button>
      )}

      {progresso && (
        <div className="mt-3">
          <div className="h-1.5 w-full overflow-hidden rounded bg-white/10">
            <div
              className="h-full bg-[#c98a5e] transition-all"
              style={{ width: `${percentual}%` }}
            />
          </div>
          <p className="mt-1 text-[10px] tabular-nums text-neutral-400">
            {progresso.concluidos}/{progresso.total} · {percentual}%
            {progresso.falhas > 0 && ` · ${progresso.falhas} falha(s)`}
          </p>
        </div>
      )}

      {resumo && (
        <p className="mt-2 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300">
          {resumo}
        </p>
      )}

      {erro && (
        <p className="mt-2 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300">
          {erro}
        </p>
      )}

      {itens.length > 0 && (
        <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto pr-1">
          {itens.map((item, indice) => (
            <li
              key={`${item.nome}-${indice}`}
              className="rounded border border-white/10 bg-white/[0.02] px-2 py-1"
            >
              <p className="truncate text-[10px] text-neutral-300">
                {item.nome}
              </p>
              <p className={`text-[10px] ${CORES[item.status]}`}>
                {ROTULOS[item.status]}
                {item.bytes !== undefined && ` · ${bytesLegiveis(item.bytes)}`}
              </p>
              {item.motivo && (
                <p className="text-[10px] leading-snug text-red-400">
                  {item.motivo}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}