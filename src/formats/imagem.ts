// src/formats/imagem.ts
// Porta de entrada de todo arquivo de imagem. Nada entra no produto sem passar por aqui.

export const TIPOS_ACEITOS = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/bmp",
];

// Guarda contra "bomba de descompressão": um arquivo de 2 MB que vira
// 400 megapixels na memória e trava o computador do usuário.
export const LIMITE_PIXELS = 80_000_000;

export type ResultadoAbertura =
  | { ok: true; bitmap: ImageBitmap; nome: string; largura: number; altura: number }
  | { ok: false; motivo: string };

export async function abrirArquivoDeImagem(
  arquivo: File
): Promise<ResultadoAbertura> {
  // 1. Verifica o tipo. Só recusa quando o navegador informa um tipo
  // e esse tipo não está na lista; tipo vazio recebe uma chance na decodificação.
  if (arquivo.type && !TIPOS_ACEITOS.includes(arquivo.type)) {
    return {
      ok: false,
      motivo: `Formato não suportado (${
        arquivo.type || "desconhecido"
      }). Use PNG, JPEG, WebP, AVIF, GIF ou BMP.`,
    };
  }

  // 2. Decodifica. Se o arquivo estiver corrompido, o erro acontece aqui.
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo);
  } catch {
    return {
      ok: false,
      motivo:
        "O arquivo está corrompido ou o navegador não consegue decodificar este formato. Tente abrir em outro programa e salvar novamente.",
    };
  }

  // 3. Guarda as dimensões ANTES de qualquer fechamento do bitmap.
  const largura = bitmap.width;
  const altura = bitmap.height;

  if (largura * altura > LIMITE_PIXELS) {
    bitmap.close(); // libera a memória imediatamente
    return {
      ok: false,
      motivo: `Imagem grande demais: ${largura}×${altura} pixels. O limite atual é 80 megapixels.`,
    };
  }

  return { ok: true, bitmap, nome: arquivo.name, largura, altura };
}