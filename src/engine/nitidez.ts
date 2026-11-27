// src/engine/nitidez.ts
import { obterFonte } from "@/engine/fontes";

type ItemCache = { valor: number; bitmap: ImageBitmap };

const cache = new Map<string, ItemCache>();
const esperando = new Map<number, (dados: Uint8ClampedArray | null) => void>();
let trabalhador: Worker | null = null;
let proximoId = 1;

function obterTrabalhador(): Worker {
  if (trabalhador) return trabalhador;

  trabalhador = new Worker(new URL("./nitidez.worker.ts", import.meta.url));

  trabalhador.onmessage = (evento: MessageEvent<{ id: number; dados: Uint8ClampedArray }>) => {
    const { id, dados } = evento.data;
    const resolver = esperando.get(id);
    if (resolver) {
      esperando.delete(id);
      resolver(dados);
    }
  };

  // Se o worker falhar, ninguém pode ficar esperando para sempre.
  trabalhador.onerror = () => {
    for (const resolver of esperando.values()) resolver(null);
    esperando.clear();
  };

  return trabalhador;
}

/**
 * Devolve a versão nítida APENAS se ela existir para o valor pedido.
 * Usada pelo motor de composição, que é síncrono e não pode esperar o worker.
 */
export function obterNitidez(camadaId: string, valor: number): ImageBitmap | null {
  const item = cache.get(camadaId);
  if (!item) return null;
  if (Math.round(item.valor) !== Math.round(valor)) return null;
  return item.bitmap;
}

export type ResultadoNitidez = "ok" | "sem-fonte" | "erro";

export async function aplicarNitidez(
  camadaId: string,
  valor: number
): Promise<ResultadoNitidez> {
  if (valor <= 0) {
    esquecerNitidez(camadaId);
    return "ok";
  }

  const fonte = obterFonte(camadaId);
  if (!fonte) return "sem-fonte";

  const tela = document.createElement("canvas");
  tela.width = fonte.width;
  tela.height = fonte.height;

  const ctx = tela.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "erro";

  ctx.drawImage(fonte, 0, 0);
  const dados = ctx.getImageData(0, 0, tela.width, tela.height);

  const id = proximoId++;

  const resposta = await new Promise<Uint8ClampedArray | null>((resolver) => {
    esperando.set(id, resolver);
    obterTrabalhador().postMessage(
      {
        id,
        dados: dados.data,
        largura: tela.width,
        altura: tela.height,
        intensidade: valor,
      },
      [dados.data.buffer]
    );
  });

  if (!resposta) return "erro";

  // O TypeScript recente diferencia ArrayBuffer de SharedArrayBuffer.
  // O construtor de ImageData exige ArrayBuffer, e o array que vem do worker
  // é do tipo genérico. Criar o ImageData pelo contexto e copiar os bytes
  // resolve a tipagem sem precisar de cast forçado.
  const imagem = ctx.createImageData(tela.width, tela.height);
  imagem.data.set(resposta);
  const bitmap = await createImageBitmap(imagem);

  const anterior = cache.get(camadaId);
  if (anterior) anterior.bitmap.close();
  cache.set(camadaId, { valor, bitmap });

  return "ok";
}

export function esquecerNitidez(camadaId: string): void {
  const item = cache.get(camadaId);
  if (!item) return;
  item.bitmap.close();
  cache.delete(camadaId);
}

export function limparNitidezes(): void {
  for (const item of cache.values()) item.bitmap.close();
  cache.clear();
}

/**
 * Aplica nitidez em um bitmap SEM cache e SEM registrar em camada.
 * Usada pelo lote, onde cada imagem é temporária e não deve ocupar o
 * cache do editor. Devolve null se não for possível processar.
 */
export async function aplicarNitidezEmBitmap(
  bitmap: ImageBitmap,
  valor: number
): Promise<ImageBitmap | null> {
  if (valor <= 0) return null;

  const tela = document.createElement("canvas");
  tela.width = bitmap.width;
  tela.height = bitmap.height;

  const ctx = tela.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(bitmap, 0, 0);
  const dados = ctx.getImageData(0, 0, tela.width, tela.height);

  const id = proximoId++;

  const resposta = await new Promise<Uint8ClampedArray | null>((resolver) => {
    esperando.set(id, resolver);
    obterTrabalhador().postMessage(
      {
        id,
        dados: dados.data,
        largura: tela.width,
        altura: tela.height,
        intensidade: valor,
      },
      [dados.data.buffer]
    );
  });

  if (!resposta) return null;

  // Mesma correção de tipagem do ImageData que já aplicamos antes.
  const imagem = ctx.createImageData(tela.width, tela.height);
  imagem.data.set(resposta);

  return createImageBitmap(imagem);
}