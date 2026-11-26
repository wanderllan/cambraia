// src/app/page.tsx
"use client";

import { useState } from "react";
import type { ChangeEvent } from "react";
import { abrirArquivoDeImagem } from "@/formats/imagem";
import {
  atualizarCamada,
  criarCamada,
  criarPranchaDeImagem,
  AJUSTES_NEUTROS,
} from "@/core/prancha";
import type { Ajustes, Prancha } from "@/core/prancha";
import {
  adicionarPasso,
  aplicarReceita,
  lerReceita,
  receitaVazia,
} from "@/core/receita";
import type { PassoReceita, Receita } from "@/core/receita";
import {
  guardarFonte,
  limparFontes,
  obterFonte,
  removerFonte,
} from "@/engine/fontes";
import {
  aplicarNitidez,
  esquecerNitidez,
  limparNitidezes,
} from "@/engine/nitidez";
import {
  limparMascara,
  limparMascaras,
  pintarMascara,
  removerMascara,
  temMascara,
} from "@/engine/mascaras";
import Palco from "@/canvas/Palco";
import type { Ferramenta } from "@/canvas/Palco";
import PainelCamadas from "@/ui/PainelCamadas";
import PainelAjustes from "@/ui/PainelAjustes";
import PainelReceita from "@/ui/PainelReceita";
import PainelExportar from "@/ui/PainelExportar";
import BarraFerramentas from "@/ui/BarraFerramentas";

const ACEITOS =
  "image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp";

type Aba = "editar" | "receita" | "exportar";

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "editar", rotulo: "Editar" },
  { id: "receita", rotulo: "Receita" },
  { id: "exportar", rotulo: "Exportar" },
];

export default function Home() {
  const [prancha, setPrancha] = useState<Prancha | null>(null);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aba, setAba] = useState<Aba>("editar");

  const [versao, setVersao] = useState(0);

  const [ferramenta, setFerramenta] = useState<Ferramenta>("navegar");
  const [raioPincel, setRaioPincel] = useState(40);
  const [calculando, setCalculando] = useState(false);

  const [receita, setReceita] = useState<Receita>(() => receitaVazia());

  const camadaSelecionada =
    prancha?.camadas.find((c) => c.id === selecionadaId) ?? null;

  function registrar(passo: PassoReceita) {
    setReceita((atual) => adicionarPasso(atual, passo));
  }

  // A data da receita é gerada AQUI, dentro de um evento de usuário.
  // Nunca durante a renderização — é isso que quebrava o build.
  function novaReceita(nome: string): Receita {
    return receitaVazia(nome, new Date().toISOString());
  }

  function indiceDaCamada(id: string): number {
    if (!prancha) return 0;
    const i = prancha.camadas.findIndex((c) => c.id === id);
    return i < 0 ? 0 : i;
  }

  async function abrirPrimeiraImagem(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;

    setErro(null);
    setAviso(null);
    setOcupado(true);
    const resultado = await abrirArquivoDeImagem(arquivo);
    setOcupado(false);

    if (!resultado.ok) {
      setErro(resultado.motivo);
      return;
    }

    limparFontes();
    limparNitidezes();
    limparMascaras();

    const nova = criarPranchaDeImagem(
      resultado.nome,
      resultado.largura,
      resultado.altura
    );
    const base = nova.camadas[0];
    guardarFonte(base.id, resultado.bitmap);

    setPrancha(nova);
    setSelecionadaId(base.id);
    setFerramenta("navegar");
    setReceita(novaReceita(resultado.nome));
    setAba("editar");
    setVersao((v) => v + 1);
  }

  async function adicionarCamada(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo || !prancha) return;

    setErro(null);
    setAviso(null);
    setOcupado(true);
    const resultado = await abrirArquivoDeImagem(arquivo);
    setOcupado(false);

    if (!resultado.ok) {
      setErro(resultado.motivo);
      return;
    }

    const camada = criarCamada(resultado.nome);
    const escala = Math.min(
      1,
      prancha.largura / resultado.largura,
      prancha.altura / resultado.altura
    );

    guardarFonte(camada.id, resultado.bitmap);

    setPrancha({
      ...prancha,
      camadas: [...prancha.camadas, { ...camada, escala }],
    });
    setSelecionadaId(camada.id);
  }

  function alternarVisivel(id: string) {
    if (!prancha) return;
    const camada = prancha.camadas.find((c) => c.id === id);
    if (!camada) return;

    setPrancha(atualizarCamada(prancha, id, { visivel: !camada.visivel }));
    registrar({
      tipo: "visibilidade",
      camada: indiceDaCamada(id),
      de: camada.visivel,
      para: !camada.visivel,
    });
  }

  function alterarOpacidade(id: string, opacidade: number) {
    if (!prancha) return;
    const camada = prancha.camadas.find((c) => c.id === id);
    if (!camada || camada.opacidade === opacidade) return;

    setPrancha(atualizarCamada(prancha, id, { opacidade }));
    registrar({
      tipo: "opacidade",
      camada: indiceDaCamada(id),
      de: camada.opacidade,
      para: opacidade,
    });
  }

  function removerCamada(id: string) {
    if (!prancha) return;
    if (prancha.camadas.length <= 1) {
      setErro("A prancha precisa de pelo menos uma camada.");
      return;
    }

    removerFonte(id);
    removerMascara(id);
    esquecerNitidez(id);

    const restantes = prancha.camadas.filter((c) => c.id !== id);
    setPrancha({ ...prancha, camadas: restantes });

    if (selecionadaId === id) {
      setSelecionadaId(restantes[restantes.length - 1]?.id ?? null);
    }
    setVersao((v) => v + 1);
  }

  async function alterarAjuste(campo: keyof Ajustes, valor: number) {
    if (!prancha || !camadaSelecionada) return;

    const anterior = camadaSelecionada.ajustes[campo];
    if (anterior === valor) return;

    const ajustes = { ...camadaSelecionada.ajustes, [campo]: valor };
    setPrancha(atualizarCamada(prancha, camadaSelecionada.id, { ajustes }));

    registrar({
      tipo: "ajuste",
      camada: indiceDaCamada(camadaSelecionada.id),
      campo,
      de: anterior,
      para: valor,
    });

    if (campo === "nitidez") {
      setCalculando(true);
      const resultado = await aplicarNitidez(camadaSelecionada.id, valor);
      setCalculando(false);

      if (resultado === "erro") {
        setErro(
          "Não foi possível calcular a nitidez. Tente um valor menor ou recarregue a página."
        );
      }
      setVersao((v) => v + 1);
    }
  }

  function zerarAjustes() {
    if (!prancha || !camadaSelecionada) return;

    const id = camadaSelecionada.id;
    const indice = indiceDaCamada(id);

    (Object.keys(AJUSTES_NEUTROS) as (keyof Ajustes)[]).forEach((campo) => {
      const anterior = camadaSelecionada.ajustes[campo];
      if (anterior !== AJUSTES_NEUTROS[campo]) {
        registrar({
          tipo: "ajuste",
          camada: indice,
          campo,
          de: anterior,
          para: AJUSTES_NEUTROS[campo],
        });
      }
    });

    setPrancha(
      atualizarCamada(prancha, id, { ajustes: { ...AJUSTES_NEUTROS } })
    );
    esquecerNitidez(id);
    setVersao((v) => v + 1);
  }

  function pintar(
    camadaId: string,
    x: number,
    y: number,
    raio: number,
    modo: "ocultar" | "revelar",
    anterior: { x: number; y: number } | null
  ) {
    const fonte = obterFonte(camadaId);
    if (!fonte) return;

    pintarMascara(
      camadaId,
      fonte.width,
      fonte.height,
      x,
      y,
      raio,
      modo,
      anterior
    );
    setVersao((v) => v + 1);
  }

  function limparMascaraDaCamada() {
    if (!camadaSelecionada) return;
    limparMascara(camadaSelecionada.id);
    setVersao((v) => v + 1);
  }

  async function importarReceita(texto: string) {
    if (!prancha) {
      setErro("Abra uma imagem antes de aplicar uma receita.");
      return;
    }

    setErro(null);
    setAviso(null);

    const leitura = lerReceita(texto);
    if (!leitura.ok) {
      setErro(leitura.motivo);
      return;
    }

    const { prancha: nova, aplicados, ignorados } = aplicarReceita(
      prancha,
      leitura.receita
    );

    setPrancha(nova);
    setReceita(leitura.receita);
    setVersao((v) => v + 1);

    setCalculando(true);
    for (const camada of nova.camadas) {
      if (camada.ajustes.nitidez > 0) {
        esquecerNitidez(camada.id);
        await aplicarNitidez(camada.id, camada.ajustes.nitidez);
      }
    }
    setCalculando(false);
    setVersao((v) => v + 1);

    const partes = [
      `Receita aplicada: ${aplicados} ${
        aplicados === 1 ? "camada" : "camadas"
      } ajustada${aplicados === 1 ? "" : "s"}.`,
    ];
    if (ignorados > 0) {
      partes.push(
        `${ignorados} camada${ignorados === 1 ? "" : "s"} da receita não existe${
          ignorados === 1 ? "" : "m"
        } nesta prancha e ${ignorados === 1 ? "foi ignorada" : "foram ignoradas"}.`
      );
    }
    setAviso(partes.join(" "));
  }

  const camadaTemMascara = camadaSelecionada
    ? temMascara(camadaSelecionada.id)
    : false;

  return (
    <div className="flex h-screen w-screen flex-col bg-[#141417] text-neutral-200">
      <header className="flex items-center gap-4 border-b border-white/10 px-4 py-3">
        <span className="text-sm font-semibold tracking-wide text-[#c98a5e]">
          CAMBRAIA
        </span>

        <label className="cursor-pointer rounded border border-white/15 px-3 py-1.5 text-sm hover:bg-white/5">
          {prancha ? "Nova prancha" : "Abrir imagem"}
          <input
            type="file"
            accept={ACEITOS}
            onChange={abrirPrimeiraImagem}
            className="hidden"
          />
        </label>

        <label
          className={`cursor-pointer rounded border border-white/15 px-3 py-1.5 text-sm hover:bg-white/5 ${
            prancha ? "" : "pointer-events-none opacity-40"
          }`}
        >
          + Camada
          <input
            type="file"
            accept={ACEITOS}
            onChange={adicionarCamada}
            className="hidden"
            disabled={!prancha}
          />
        </label>

        {ocupado && <span className="text-xs text-neutral-400">Abrindo…</span>}

        {prancha && (
          <span className="ml-auto truncate text-xs text-neutral-400">
            {prancha.nome} · {prancha.largura}×{prancha.altura} px ·{" "}
            {prancha.camadas.length}{" "}
            {prancha.camadas.length === 1 ? "camada" : "camadas"}
          </span>
        )}
      </header>

      {prancha && (
        <BarraFerramentas
          ferramenta={ferramenta}
          onFerramenta={setFerramenta}
          raioPincel={raioPincel}
          onRaio={setRaioPincel}
          onLimparMascara={limparMascaraDaCamada}
          temMascara={camadaTemMascara}
          calculando={calculando}
        />
      )}

      {erro && (
        <div className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          <span>{erro}</span>
          <button
            type="button"
            onClick={() => setErro(null)}
            className="text-xs text-red-400 hover:text-red-200"
          >
            fechar
          </button>
        </div>
      )}

      {aviso && (
        <div className="flex items-center justify-between border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="text-xs text-emerald-400 hover:text-emerald-200"
          >
            fechar
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <Palco
          prancha={prancha}
          versao={versao}
          ferramenta={ferramenta}
          raioPincel={raioPincel}
          camadaAtivaId={selecionadaId}
          onPintar={pintar}
        />

        <aside className="flex w-72 shrink-0 flex-col overflow-hidden border-l border-white/10">
          {prancha ? (
            <>
              <nav className="flex shrink-0 border-b border-white/10">
                {ABAS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAba(item.id)}
                    className={`flex-1 px-2 py-2 text-[11px] ${
                      aba === item.id
                        ? "border-b-2 border-[#c98a5e] text-[#e0a377]"
                        : "text-neutral-400 hover:bg-white/5"
                    }`}
                  >
                    {item.rotulo}
                  </button>
                ))}
              </nav>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {aba === "editar" && (
                  <>
                    <PainelCamadas
                      prancha={prancha}
                      selecionadaId={selecionadaId}
                      onSelecionar={setSelecionadaId}
                      onAlternarVisivel={alternarVisivel}
                      onOpacidade={alterarOpacidade}
                      onRemover={removerCamada}
                    />
                    <PainelAjustes
                      camada={camadaSelecionada}
                      onAjuste={alterarAjuste}
                      onZerar={zerarAjustes}
                    />
                  </>
                )}

                {aba === "receita" && (
                  <PainelReceita
                    prancha={prancha}
                    receita={receita}
                    onImportar={importarReceita}
                    onLimpar={() => setReceita(novaReceita(prancha.nome))}
                  />
                )}

                {aba === "exportar" && (
                  <PainelExportar prancha={prancha} ativo={aba === "exportar"} />
                )}
              </div>
            </>
          ) : (
            <p className="p-3 text-xs text-neutral-500">
              Abra uma imagem para começar.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}