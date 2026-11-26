// src/presets/destinos.ts
// Presets de destino: como cada canal costuma entregar a imagem.
// São APROXIMAÇÕES calibradas, não especificações oficiais —
// as plataformas não publicam seus pipelines de compressão e os mudam sem avisar.

export type FormatoExportacao = "png" | "jpeg" | "webp";

export interface Destino {
  id: string;
  nome: string;
  nota: string;
  larguraMax: number;
  alturaMax: number;
  formato: FormatoExportacao;
  qualidade: number; // 0 a 1; ignorada em PNG
  modo: "conter" | "cobrir";
}

export const DESTINOS: Destino[] = [
  {
    id: "whatsapp",
    nome: "WhatsApp",
    nota: "Recompressão agressiva",
    larguraMax: 1600,
    alturaMax: 1600,
    formato: "jpeg",
    qualidade: 0.72,
    modo: "conter",
  },
  {
    id: "feed-quadrado",
    nome: "Feed 1:1",
    nota: "Corte central quadrado",
    larguraMax: 1080,
    alturaMax: 1080,
    formato: "jpeg",
    qualidade: 0.8,
    modo: "cobrir",
  },
  {
    id: "story",
    nome: "Story 9:16",
    nota: "Vertical, corte central",
    larguraMax: 1080,
    alturaMax: 1920,
    formato: "jpeg",
    qualidade: 0.8,
    modo: "cobrir",
  },
  {
    id: "linkedin",
    nome: "LinkedIn",
    nota: "Paisagem larga",
    larguraMax: 1200,
    alturaMax: 627,
    formato: "jpeg",
    qualidade: 0.78,
    modo: "cobrir",
  },
  {
    id: "email",
    nome: "E-mail",
    nota: "Leve para não pesar",
    larguraMax: 1200,
    alturaMax: 1200,
    formato: "jpeg",
    qualidade: 0.6,
    modo: "conter",
  },
  {
    id: "hero-web",
    nome: "Herói de site",
    nota: "WebP, boa relação peso/qualidade",
    larguraMax: 1920,
    alturaMax: 1920,
    formato: "webp",
    qualidade: 0.82,
    modo: "conter",
  },
  {
    id: "impressao-a4",
    nome: "Impressão A4",
    nota: "300 dpi, arquivo grande",
    larguraMax: 2480,
    alturaMax: 3508,
    formato: "png",
    qualidade: 1,
    modo: "conter",
  },
];

export const AVISO_DESTINOS =
  "Os destinos são aproximações calibradas. Cada plataforma recompressa o arquivo por conta própria e muda esse processo sem avisar.";

export interface Alvo {
  largura: number;
  altura: number;
  corte: { x: number; y: number; largura: number; altura: number } | null;
}

/**
 * Calcula o tamanho final e o eventual corte para um destino.
 * Regra: NUNCA ampliamos a imagem. Ampliar não devolve detalhe e só
 * aumenta o peso do arquivo — o canal faria isso de qualquer forma.
 */
export function calcularAlvo(
  larguraFonte: number,
  alturaFonte: number,
  destino: Destino
): Alvo {
  if (destino.modo === "conter") {
    const escala = Math.min(
      destino.larguraMax / larguraFonte,
      destino.alturaMax / alturaFonte,
      1
    );
    return {
      largura: Math.max(1, Math.round(larguraFonte * escala)),
      altura: Math.max(1, Math.round(alturaFonte * escala)),
      corte: null,
    };
  }

  // "cobrir": recorta no centro para atingir a proporção do canal,
  // depois reduz se ainda estiver maior que o limite.
  const proporcaoAlvo = destino.larguraMax / destino.alturaMax;
  const proporcaoFonte = larguraFonte / alturaFonte;

  let corteL = larguraFonte;
  let corteA = alturaFonte;
  let x = 0;
  let y = 0;

  if (proporcaoFonte > proporcaoAlvo) {
    corteL = Math.round(alturaFonte * proporcaoAlvo);
    x = Math.round((larguraFonte - corteL) / 2);
  } else if (proporcaoFonte < proporcaoAlvo) {
    corteA = Math.round(larguraFonte / proporcaoAlvo);
    y = Math.round((alturaFonte - corteA) / 2);
  }

  const escala = Math.min(
    destino.larguraMax / corteL,
    destino.alturaMax / corteA,
    1
  );

  return {
    largura: Math.max(1, Math.round(corteL * escala)),
    altura: Math.max(1, Math.round(corteA * escala)),
    corte: { x, y, largura: corteL, altura: corteA },
  };
}