// src/engine/nitidez.worker.ts
// Roda em uma linha de execução separada do navegador (Web Worker).

export type PedidoNitidez = {
  id: number;
  dados: Uint8ClampedArray;
  largura: number;
  altura: number;
  intensidade: number; // 0 a 100
};

export type RespostaNitidez = {
  id: number;
  dados: Uint8ClampedArray;
};

// Dentro do worker, "self" é o objeto global. O cast abaixo existe apenas
// para o TypeScript aceitar um arquivo que também é lido como módulo.
const escopo = self as unknown as {
  onmessage: ((e: MessageEvent<PedidoNitidez>) => void) | null;
  postMessage: (m: RespostaNitidez, transferir?: Transferable[]) => void;
};

escopo.onmessage = (evento) => {
  const { id, dados, largura, altura, intensidade } = evento.data;
  const saida = aplicarUnsharp(dados, largura, altura, intensidade);
  // Transfere o buffer de volta sem copiar: economiza memória em imagem grande.
  escopo.postMessage({ id, dados: saida }, [saida.buffer]);
};

function aplicarUnsharp(
  pixels: Uint8ClampedArray,
  largura: number,
  altura: number,
  intensidade: number
): Uint8ClampedArray {
  const total = largura * altura;
  const forca = (intensidade / 100) * 1.6;

  // 1. Luminância (brilho) de cada pixel.
  //    Nitidez é aplicada sobre o brilho e não sobre cada canal de cor.
  //    Motivo: aplicar canal por canal cria halos coloridos nas bordas,
  //    que é o defeito clássico de nitidez mal feita.
  const lum = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    lum[i] =
      0.2126 * pixels[p] + 0.7152 * pixels[p + 1] + 0.0722 * pixels[p + 2];
  }

  const borrado = desfoqueRapido(lum, largura, altura, 2);

  // 2. Unsharp mask: reforça a diferença entre o pixel e a vizinhança borrada.
  const saida = new Uint8ClampedArray(pixels.length);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const original = lum[i];
    const diferenca = original - borrado[i];

    let fator = 1;
    if (original > 1) {
      fator = 1 + (forca * diferenca) / original;
    }
    if (fator < 0) fator = 0;

    saida[p] = Math.min(255, pixels[p] * fator);
    saida[p + 1] = Math.min(255, pixels[p + 1] * fator);
    saida[p + 2] = Math.min(255, pixels[p + 2] * fator);
    saida[p + 3] = pixels[p + 3]; // transparência nunca é alterada
  }
  return saida;
}

// Desfoque de caixa com soma deslizante: cada pixel é visitado uma vez,
// independentemente do raio. Um desfoque ingênuo seria 25x mais lento aqui.
function desfoqueRapido(
  origem: Float32Array,
  largura: number,
  altura: number,
  raio: number
): Float32Array {
  const temp = new Float32Array(origem.length);
  const fim = new Float32Array(origem.length);
  const divisor = raio * 2 + 1;
  const lim = (v: number, max: number) => (v < 0 ? 0 : v > max ? max : v);

  // Passada horizontal
  for (let y = 0; y < altura; y++) {
    const linha = y * largura;
    let soma = 0;
    for (let x = -raio; x <= raio; x++) soma += origem[linha + lim(x, largura - 1)];
    for (let x = 0; x < largura; x++) {
      temp[linha + x] = soma / divisor;
      soma +=
        origem[linha + lim(x + raio + 1, largura - 1)] -
        origem[linha + lim(x - raio, largura - 1)];
    }
  }

  // Passada vertical
  for (let x = 0; x < largura; x++) {
    let soma = 0;
    for (let y = -raio; y <= raio; y++) soma += temp[lim(y, altura - 1) * largura + x];
    for (let y = 0; y < altura; y++) {
      fim[y * largura + x] = soma / divisor;
      soma +=
        temp[lim(y + raio + 1, altura - 1) * largura + x] -
        temp[lim(y - raio, altura - 1) * largura + x];
    }
  }

  return fim;
}