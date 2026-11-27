// src/lote/lote.ts
// Motor do lote: aplica a receita em vários arquivos, um por vez.
// Tudo acontece no computador do usuário. Nenhuma imagem sai da máquina.

import { abrirArquivoDeImagem } from "@/formats/imagem";
import { atualizarCamada, criarPranchaDeImagem } from "@/core/prancha";
import { aplicarReceita } from "@/core/receita";
import type { Receita } from "@/core/receita";
import { guardarFonte, removerFonte } from "@/engine/fontes";
import { aplicarNitidezEmBitmap } from "@/engine/nitidez";
import { EXT, exportar, nomeSeguro } from "@/formats/exportar";
import { DESTINOS } from "@/presets/destinos";
import type { FormatoExportacao } from "@/presets/destinos";

// Limite de arquivos por lote. Acima disso o navegador começa a engasgar
// e o usuário perde o trabalho se a aba travar.
export const MAX_ARQUIVOS_LOTE = 50;

export interface ConfigLote {
  formato: FormatoExportacao;
  qualidade: number; // 0 a 100
  destinoId: string | null; // null = formato livre escolhido à mão
}

export interface ItemLote {
  nome: string;
  nomeSaida: string;
  status: "pendente" | "processando" | "pronto" | "falhou";
  motivo?: string;
  bytes?: number;
}

export interface ProgressoLote {
  concluidos: number;
  total: number;
  falhas: number;
}

export interface ResultadoLote {
  gerados: { nome: string; blob: Blob }[];
  falhas: { nome: string; motivo: string }[];
  cancelado: boolean;
}

export async function processarLote(params: {
  arquivos: File[];
  receita: Receita;
  config: ConfigLote;
  aoAtualizar: (indice: number, item: ItemLote) => void;
  aoProgredir: (progresso: ProgressoLote) => void;
  deveCancelar: () => boolean;
}): Promise<ResultadoLote> {
  const { arquivos, receita, config, aoAtualizar, aoProgredir, deveCancelar } =
    params;

  const destino = config.destinoId
    ? DESTINOS.find((d) => d.id === config.destinoId) ?? null
    : null;

  const gerados: { nome: string; blob: Blob }[] = [];
  const falhas: { nome: string; motivo: string }[] = [];
  const nomesUsados = new Set<string>();

  let concluidos = 0;
  let totalFalhas = 0;
  let cancelado = false;

  for (let i = 0; i < arquivos.length; i++) {
    if (deveCancelar()) {
      cancelado = true;
      break;
    }

    const arquivo = arquivos[i];
    aoAtualizar(i, {
      nome: arquivo.name,
      nomeSaida: "",
      status: "processando",
    });

    const abertura = await abrirArquivoDeImagem(arquivo);

    if (!abertura.ok) {
      // Arquivo inválido não interrompe o lote: registra e segue.
      totalFalhas += 1;
      falhas.push({ nome: arquivo.name, motivo: abertura.motivo });
      aoAtualizar(i, {
        nome: arquivo.name,
        nomeSaida: "",
        status: "falhou",
        motivo: abertura.motivo,
      });
      concluidos += 1;
      aoProgredir({ concluidos, total: arquivos.length, falhas: totalFalhas });
      continue;
    }

    // Prancha temporária. O id é único, então não colide com a prancha
    // que está aberta no editor neste momento.
    const prancha = criarPranchaDeImagem(
      abertura.nome,
      abertura.largura,
      abertura.altura
    );
    const base = prancha.camadas[0];
    guardarFonte(base.id, abertura.bitmap);

    let nomeSaida = "";

    try {
      const comReceita = aplicarReceita(prancha, receita).prancha;
      let trabalhada = comReceita;

      // Nitidez é a única operação que altera pixels de verdade. No lote ela
      // é resolvida no bitmap antes da composição, e o campo é zerado para
      // o motor de renderização não tentar buscar no cache do editor.
      const camadaBase = comReceita.camadas[0];
      if (camadaBase.ajustes.nitidez > 0) {
        const nitida = await aplicarNitidezEmBitmap(
          abertura.bitmap,
          camadaBase.ajustes.nitidez
        );
        if (nitida) {
          guardarFonte(base.id, nitida);
          trabalhada = atualizarCamada(comReceita, camadaBase.id, {
            ajustes: { ...camadaBase.ajustes, nitidez: 0 },
          });
        }
      }

      const saida = await exportar(
        trabalhada,
        config.formato,
        config.qualidade / 100,
        destino ?? undefined
      );

      const extensao = EXT[destino ? destino.formato : config.formato];
      nomeSaida = `${nomeSeguro(arquivo.name)}-lote.${extensao}`;

      // Dois arquivos com o mesmo nome sobrescreveriam um ao outro no ZIP.
      let contador = 1;
      while (nomesUsados.has(nomeSaida)) {
        nomeSaida = `${nomeSeguro(arquivo.name)}-lote-${contador}.${extensao}`;
        contador += 1;
      }
      nomesUsados.add(nomeSaida);

      gerados.push({ nome: nomeSaida, blob: saida.blob });
      aoAtualizar(i, {
        nome: arquivo.name,
        nomeSaida,
        status: "pronto",
        bytes: saida.blob.size,
      });
    } catch (erro) {
      totalFalhas += 1;
      const motivo =
        erro instanceof Error ? erro.message : "Falha ao processar o arquivo.";
      falhas.push({ nome: arquivo.name, motivo });
      aoAtualizar(i, {
        nome: arquivo.name,
        nomeSaida,
        status: "falhou",
        motivo,
      });
    } finally {
      // Libera a memória da imagem em QUALQUER caso, inclusive erro.
      // Sem isso, 50 fotos ficariam vivas até fechar a aba.
      removerFonte(base.id);
    }

    concluidos += 1;
    aoProgredir({ concluidos, total: arquivos.length, falhas: totalFalhas });

    // Devolve o controle ao navegador entre um arquivo e outro, para a
    // tela continuar respondendo ao clique no botão Cancelar.
    await new Promise((resolver) => setTimeout(resolver, 0));
  }

  return { gerados, falhas, cancelado };
}

/**
 * Junta todos os arquivos gerados em um único .zip.
 * Sem ZIP, o navegador bloquearia do segundo download em diante.
 */
export async function empacotarZip(
  gerados: { nome: string; blob: Blob }[]
): Promise<Blob> {
  const { zipSync } = await import("fflate");

  const entradas: Record<string, Uint8Array> = {};
  for (const item of gerados) {
    entradas[item.nome] = new Uint8Array(await item.blob.arrayBuffer());
  }

  // Nível 0: imagens já chegam comprimidas pelo próprio formato.
  // Recomprimir gastaria tempo sem reduzir tamanho de forma relevante.
  const bytes = zipSync(entradas, { level: 0 });

  const copia = new Uint8Array(bytes.byteLength);
  copia.set(bytes);

  return new Blob([copia.buffer], { type: "application/zip" });
}