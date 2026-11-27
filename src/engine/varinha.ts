// src/engine/varinha.ts
// Seleção por semelhança de cor (varinha). Encontra a região contígua de
// pixels parecidos com o ponto clicado. Não altera a imagem: só descreve
// a região num canvas branco, que depois é aplicado à máscara da camada.

export interface ResultadoVarinha {
  ok: boolean;
  motivo?: string;
  canvas?: HTMLCanvasElement;
  selecionados?: number;
}

// Limite de segurança: o preenchimento percorre cada pixel uma vez.
// Acima disso o navegador trava por segundos e o usuário acha que quebrou.
const LIMITE_PIXELS = 30_000_000;

export function selecionarPorCor(
  fonte: ImageBitmap,
  x: number,
  y: number,
  tolerancia: number
): ResultadoVarinha {
  const largura = fonte.width;
  const altura = fonte.height;

  if (largura * altura > LIMITE_PIXELS) {
    return {
      ok: false,
      motivo:
        "Imagem grande demais para a varinha (limite 30 megapixels). Use o laço ou reduza a imagem.",
    };
  }

  if (x < 0 || y < 0 || x >= largura || y >= altura) {
    return { ok: false, motivo: "Clique dentro da imagem da camada." };
  }

  // Lê os pixels reais da camada.
  const leitura = document.createElement("canvas");
  leitura.width = largura;
  leitura.height = altura;
  const ctxLeitura = leitura.getContext("2d", { willReadFrequently: true });
  if (!ctxLeitura) return { ok: false, motivo: "Canvas indisponível." };

  ctxLeitura.drawImage(fonte, 0, 0);
  const dados = ctxLeitura.getImageData(0, 0, largura, altura).data;

  const semente = (y * largura + x) * 4;
  const r0 = dados[semente];
  const g0 = dados[semente + 1];
  const b0 = dados[semente + 2];
  const a0 = dados[semente + 3];

  // Tolerância de 0 a 100 vira limite de diferença média por canal (0 a 255).
  const limite = Math.max(0, Math.min(100, tolerancia)) * 2.55;
  const sementeTransparente = a0 < 16;

  // Decide se um pixel pertence à mesma região do ponto clicado.
  const combina = (indice: number): boolean => {
    const p = indice * 4;
    const a = dados[p + 3];

    // Região transparente: compara apenas a transparência.
    if (sementeTransparente) return a < 16 + limite;

    if (Math.abs(a - a0) > limite) return false;

    const dr = Math.abs(dados[p] - r0);
    const dg = Math.abs(dados[p + 1] - g0);
    const db = Math.abs(dados[p + 2] - b0);
    return (dr + dg + db) / 3 <= limite;
  };

  const visitado = new Uint8Array(largura * altura);
  const selecionado = new Uint8Array(largura * altura);
  const pilha: number[] = [y * largura + x];
  let total = 0;

  // Preenchimento por linhas ("scanline"): percorre cada pixel uma única vez.
  // Um preenchimento ingênuo, pixel a pixel, seria muito mais lento.
  while (pilha.length > 0) {
    const indice = pilha.pop() as number;
    const py = Math.floor(indice / largura);

    if (visitado[indice]) continue;

    let esquerda = indice - py * largura;
    while (
      esquerda >= 0 &&
      !visitado[py * largura + esquerda] &&
      combina(py * largura + esquerda)
    ) {
      esquerda -= 1;
    }
    esquerda += 1;

    let acima = false;
    let abaixo = false;

    while (
      esquerda < largura &&
      !visitado[py * largura + esquerda] &&
      combina(py * largura + esquerda)
    ) {
      const i = py * largura + esquerda;
      visitado[i] = 1;
      selecionado[i] = 1;
      total += 1;

      if (py > 0) {
        const cima = i - largura;
        const entra = !visitado[cima] && combina(cima);
        if (entra && !acima) {
          pilha.push(cima);
          acima = true;
        } else if (!entra) {
          acima = false;
        }
      }

      if (py < altura - 1) {
        const baixo = i + largura;
        const entra = !visitado[baixo] && combina(baixo);
        if (entra && !abaixo) {
          pilha.push(baixo);
          abaixo = true;
        } else if (!entra) {
          abaixo = false;
        }
      }

      esquerda += 1;
    }
  }

  if (total === 0) {
    return {
      ok: false,
      motivo:
        "Nenhum pixel parecido com o ponto clicado. Aumente a tolerância e tente de novo.",
    };
  }

  // Monta a região como imagem branca opaca sobre fundo transparente.
  const saida = new ImageData(largura, altura);
  for (let i = 0; i < selecionado.length; i++) {
    if (selecionado[i]) {
      const p = i * 4;
      saida.data[p] = 255;
      saida.data[p + 1] = 255;
      saida.data[p + 2] = 255;
      saida.data[p + 3] = 255;
    }
  }

  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  const ctxSaida = tela.getContext("2d");
  if (!ctxSaida) return { ok: false, motivo: "Canvas indisponível." };
  ctxSaida.putImageData(saida, 0, 0);

  return { ok: true, canvas: tela, selecionados: total };
}