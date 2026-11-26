// src/ui/PainelExportar.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import type { Prancha } from "@/core/prancha";
import { AVISO_DESTINOS, DESTINOS } from "@/presets/destinos";
import type { Destino, FormatoExportacao } from "@/presets/destinos";
import {
  baixar,
  bytesLegiveis,
  exportar,
  nomeSeguro,
  simularDestino,
  EXT,
} from "@/formats/exportar";
import type { Ensaio } from "@/formats/exportar";

type Props = {
  prancha: Prancha;
  ativo: boolean;
};

const FORMATOS: { valor: FormatoExportacao; rotulo: string }[] = [
  { valor: "png", rotulo: "PNG" },
  { valor: "jpeg", rotulo: "JPEG" },
  { valor: "webp", rotulo: "WebP" },
];

export default function PainelExportar({ prancha, ativo }: Props) {
  const [formato, setFormato] = useState<FormatoExportacao>("jpeg");
  const [qualidade, setQualidade] = useState(85);
  const [ensaios, setEnsaios] = useState<Record<string, Ensaio>>({});
  const [calculando, setCalculando] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recarregar, setRecarregar] = useState(0);

  const urls = useRef<string[]>([]);

  function revogarUrls() {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
  }

  // Calcula o ensaio ao abrir a aba. Recalcular automaticamente a cada
  // ajuste travaria a tela: cada destino exige uma codificação completa.
  useEffect(() => {
    if (!ativo) return;

    let cancelado = false;

    (async () => {
      setCalculando(true);
      setErro(null);

      try {
        const novos: Record<string, Ensaio> = {};

        for (const destino of DESTINOS) {
          const ensaio = await simularDestino(prancha, destino);
          if (cancelado) {
            URL.revokeObjectURL(ensaio.url);
            return;
          }
          novos[destino.id] = ensaio;
        }

        revogarUrls();
        urls.current = Object.values(novos).map((e) => e.url);
        setEnsaios(novos);
      } catch {
        setErro(
          "Não foi possível calcular o ensaio. Tente novamente ou use uma imagem menor."
        );
      } finally {
        if (!cancelado) setCalculando(false);
      }
    })();

    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo, prancha.id, recarregar]);

  useEffect(() => {
    return () => revogarUrls();
  }, []);

  async function baixarPadrao() {
    setOcupado("padrao");
    setErro(null);
    try {
      const r = await exportar(prancha, formato, qualidade / 100);
      baixar(r.blob, `${nomeSeguro(prancha.nome)}.${EXT[formato]}`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao exportar.");
    } finally {
      setOcupado(null);
    }
  }

  async function baixarDestino(destino: Destino) {
    setOcupado(destino.id);
    setErro(null);
    try {
      const r = await exportar(prancha, formato, qualidade / 100, destino);
      baixar(
        r.blob,
        `${nomeSeguro(prancha.nome)}-${destino.id}.${EXT[destino.formato]}`
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao exportar.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <section className="p-3">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
        Exportar
      </h2>

      <div className="flex overflow-hidden rounded border border-white/15">
        {FORMATOS.map((f) => (
          <button
            key={f.valor}
            type="button"
            onClick={() => setFormato(f.valor)}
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
        <label className="mt-3 block">
          <span className="flex items-center justify-between text-[11px] text-neutral-400">
            Qualidade
            <span className="tabular-nums text-neutral-300">{qualidade}%</span>
          </span>
          <input
            type="range"
            min={30}
            max={100}
            value={qualidade}
            onChange={(e) => setQualidade(Number(e.target.value))}
            className="mt-1 h-1 w-full accent-[#c98a5e]"
          />
        </label>
      )}

      <button
        type="button"
        onClick={baixarPadrao}
        disabled={ocupado !== null}
        className="mt-3 w-full rounded border border-[#c98a5e]/60 bg-[#c98a5e]/15 px-3 py-1.5 text-xs text-[#e0a377] hover:bg-[#c98a5e]/25 disabled:pointer-events-none disabled:opacity-40"
      >
        {ocupado === "padrao"
          ? "Gerando arquivo…"
          : `Baixar ${formato.toUpperCase()} no tamanho original`}
      </button>

      <div className="mt-4 border-t border-white/10 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
            Ensaio de destino
          </span>
          <button
            type="button"
            onClick={() => setRecarregar((v) => v + 1)}
            disabled={calculando}
            className="rounded border border-white/15 px-2 py-0.5 text-[10px] hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
          >
            {calculando ? "calculando…" : "Recalcular"}
          </button>
        </div>

        {calculando && (
          <p className="mb-2 text-[10px] text-neutral-500">
            Codificando a imagem para cada canal. Isso leva alguns segundos.
          </p>
        )}

        <ul className="space-y-2">
          {DESTINOS.map((destino) => {
            const ensaio = ensaios[destino.id];
            return (
              <li
                key={destino.id}
                className="rounded border border-white/10 bg-white/[0.02] p-2"
              >
                <div className="flex items-start gap-2">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded border border-white/10 bg-[#0f0f12]">
                    {ensaio ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={ensaio.url}
                        alt={`Ensaio para ${destino.nome}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[9px] text-neutral-600">
                        —
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] text-neutral-200">
                      {destino.nome}
                    </p>
                    <p className="truncate text-[10px] text-neutral-500">
                      {destino.nota}
                    </p>
                    {ensaio && (
                      <p className="mt-0.5 text-[10px] tabular-nums text-neutral-400">
                        {ensaio.largura}×{ensaio.altura} ·{" "}
                        {bytesLegiveis(ensaio.bytes)}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => baixarDestino(destino)}
                  disabled={ocupado !== null}
                  className="mt-1.5 w-full rounded border border-white/15 px-2 py-1 text-[10px] hover:bg-white/5 disabled:pointer-events-none disabled:opacity-40"
                >
                  {ocupado === destino.id ? "Gerando…" : `Baixar para ${destino.nome}`}
                </button>
              </li>
            );
          })}
        </ul>

        <p className="mt-2 text-[10px] leading-relaxed text-neutral-500">
          {AVISO_DESTINOS}
        </p>
      </div>

      {erro && (
        <p className="mt-2 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300">
          {erro}
        </p>
      )}
    </section>
  );
}