// src/formats/exportar.ts
// Codificação e download. Uma única porta de saída para todo arquivo produzido.

import type { Prancha } from "@/core/prancha";
import { renderizarPrancha } from "@/engine/renderizar";
import { calcularAlvo } from "@/presets/destinos";
import type { Alvo, Destino, FormatoExportacao } from "@/presets/destinos";

const MIME: Record<FormatoExportacao, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export const EXT: Record<FormatoExportacao, string> = {
  png: "png",
  jpeg: "jpg",
  webp: "webp",
};

export function nomeSeguro(nome: string): string {
  const base = nome
    .replace(/\.[^.]+$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return base || "cambraia";
}

export function bytesLegiveis(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function paraBlob(
  tela: HTMLCanvasElement,
  tipo: string,
  qualidade?: number
): Promise<Blob> {
  return new Promise((resolver, rejeitar) => {
    tela.toBlob(
      (blob) => {
        // toBlob devolve null quando o navegador não consegue codificar
        // o tipo pedido. Sem essa checagem, o erro apareceria como
        // "download de arquivo vazio" e seria muito mais difícil de achar.
        if (blob) resolver(blob);
        else
          rejeitar(
            new Error(
              `O navegador não conseguiu gerar ${tipo}. Tente outro formato.`
            )
          );
      },
      tipo,
      qualidade
    );
  });
}

function copiarTela(origem: HTMLCanvasElement): HTMLCanvasElement {
  // O motor reaproveita o canvas entre desenhos: sem esta cópia,
  // a próxima renderização apagaria a imagem antes da codificação terminar.
  const tela = document.createElement("canvas");
  tela.width = origem.width;
  tela.height = origem.height;
  tela.getContext("2d")?.drawImage(origem, 0, 0);
  return tela;
}

function comporSaida(
  origem: HTMLCanvasElement,
  largura: number,
  altura: number,
  corte: Alvo["corte"],
  formato: FormatoExportacao
): HTMLCanvasElement {
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;

  const ctx = tela.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível neste navegador.");

  // JPEG não tem canal de transparência. Sem preencher branco, toda área
  // vazia vira PRETA no arquivo final — o erro mais comum de exportação.
  if (formato === "jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, largura, altura);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (corte) {
    ctx.drawImage(
      origem,
      corte.x,
      corte.y,
      corte.largura,
      corte.altura,
      0,
      0,
      largura,
      altura
    );
  } else {
    ctx.drawImage(origem, 0, 0, largura, altura);
  }

  return tela;
}

export interface ResultadoExportacao {
  blob: Blob;
  largura: number;
  altura: number;
}

export async function exportar(
  prancha: Prancha,
  formato: FormatoExportacao,
  qualidade: number,
  destino?: Destino
): Promise<ResultadoExportacao> {
  const composta = renderizarPrancha(prancha);
  const copia = copiarTela(composta);

  const fmt = destino ? destino.formato : formato;
  const qual = destino ? destino.qualidade : qualidade;

  const alvo: Alvo = destino
    ? calcularAlvo(copia.width, copia.height, destino)
    : { largura: copia.width, altura: copia.height, corte: null };

  const tela = comporSaida(copia, alvo.largura, alvo.altura, alvo.corte, fmt);
  const blob = await paraBlob(
    tela,
    MIME[fmt],
    fmt === "png" ? undefined : qual
  );

  return { blob, largura: alvo.largura, altura: alvo.altura };
}

export interface Ensaio {
  url: string;
  bytes: number;
  largura: number;
  altura: number;
}

/**
 * Ensaio de Destino: codifica a imagem REALMENTE com as regras do canal
 * e devolve o arquivo resultante para pré-visualização.
 * Não é um filtro que "imita" a degradação — é a degradação de verdade.
 */
export async function simularDestino(
  prancha: Prancha,
  destino: Destino
): Promise<Ensaio> {
  const composta = renderizarPrancha(prancha);
  const copia = copiarTela(composta);

  const alvo = calcularAlvo(copia.width, copia.height, destino);
  const tela = comporSaida(
    copia,
    alvo.largura,
    alvo.altura,
    alvo.corte,
    destino.formato
  );

  const blob = await paraBlob(
    tela,
    MIME[destino.formato],
    destino.formato === "png" ? undefined : destino.qualidade
  );

  return {
    url: URL.createObjectURL(blob),
    bytes: blob.size,
    largura: alvo.largura,
    altura: alvo.altura,
  };
}

export function baixar(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Libera a memória só depois que o navegador iniciou o download.
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}