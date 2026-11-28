// src/canvas/geometria.ts
// Conversão entre coordenada da PRANCHA e coordenada INTERNA da camada.
// Existe num arquivo próprio para que pincel, laço, retângulo, varinha e
// alças usem a MESMA fórmula. Se cada um fizesse a conta por conta própria,
// bastaria um esquecer a rotação para a seleção cair no lugar errado.

export type Ponto = { x: number; y: number };

export type Alca = "nw" | "ne" | "se" | "sw" | "n" | "s" | "e" | "w";

export interface GeometriaCamada {
  x: number;
  y: number;
  largura: number; // já multiplicada pela escala, em unidades da prancha
  altura: number;
  angulo: number;
}

export function centroDaCamada(g: GeometriaCamada): Ponto {
  return { x: g.x + g.largura / 2, y: g.y + g.altura / 2 };
}

/** Gira um vetor em torno da origem (0,0). */
export function girar(p: Ponto, graus: number): Ponto {
  const r = (graus * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

/**
 * Prancha -> interno da camada.
 * O resultado já está na mesma unidade da caixa (não em pixel da fonte).
 * Para chegar ao pixel da imagem, divida pela escala do eixo.
 */
export function pranchaParaLocal(p: Ponto, g: GeometriaCamada): Ponto {
  const c = centroDaCamada(g);
  const d = girar({ x: p.x - c.x, y: p.y - c.y }, -g.angulo);
  return { x: d.x + g.largura / 2, y: d.y + g.altura / 2 };
}

/** Interno da camada -> prancha. */
export function localParaPrancha(p: Ponto, g: GeometriaCamada): Ponto {
  const c = centroDaCamada(g);
  const d = girar({ x: p.x - g.largura / 2, y: p.y - g.altura / 2 }, g.angulo);
  return { x: d.x + c.x, y: d.y + c.y };
}

/** Normaliza qualquer ângulo para a faixa 0 a 359. */
export function normalizarAngulo(graus: number): number {
  return ((graus % 360) + 360) % 360;
}

/** Posição de uma alça no espaço interno da camada. */
export function pontoDaAlca(
  alca: Alca,
  largura: number,
  altura: number
): Ponto {
  const meioX = largura / 2;
  const meioY = altura / 2;

  switch (alca) {
    case "nw":
      return { x: 0, y: 0 };
    case "n":
      return { x: meioX, y: 0 };
    case "ne":
      return { x: largura, y: 0 };
    case "e":
      return { x: largura, y: meioY };
    case "se":
      return { x: largura, y: altura };
    case "s":
      return { x: meioX, y: altura };
    case "sw":
      return { x: 0, y: altura };
    case "w":
      return { x: 0, y: meioY };
  }
}

/**
 * O canto/borda OPOSTA à alça arrastada. É o ponto que fica parado.
 * Ex.: arrastar "se" mantém "nw" fixo.
 */
function pontoAncora(alca: Alca, largura: number, altura: number): Ponto {
  const oposta: Record<Alca, Alca> = {
    nw: "se",
    n: "s",
    ne: "sw",
    e: "w",
    se: "nw",
    s: "n",
    sw: "ne",
    w: "e",
  };
  return pontoDaAlca(oposta[alca], largura, altura);
}

export interface ResultadoRedimensionamento {
  x: number;
  y: number;
  largura: number;
  altura: number;
  escalaX: number;
  escalaY: number;
}

/**
 * Redimensiona considerando a rotação.
 * A conta é feita no espaço INTERNO da camada (onde a caixa é reta) e
 * depois a caixa é reposicionada na prancha de modo que a âncora
 * permaneça exatamente onde estava. É isso que faz a alça seguir o mouse
 * mesmo com a camada girada em 37°.
 */
export function redimensionar(
  alca: Alca,
  g: GeometriaCamada,
  ponteiroPrancha: Ponto,
  proporcional: boolean,
  fonteW: number,
  fonteH: number
): ResultadoRedimensionamento {
  const w = g.largura;
  const h = g.altura;

  const ancoraPrancha = localParaPrancha(pontoAncora(alca, w, h), g);
  const ponteiroLocal = pranchaParaLocal(ponteiroPrancha, g);

  const moveEsquerda = alca === "nw" || alca === "w" || alca === "sw";
  const moveDireita = alca === "ne" || alca === "e" || alca === "se";
  const moveTopo = alca === "nw" || alca === "n" || alca === "ne";
  const moveBaixo = alca === "sw" || alca === "s" || alca === "se";

  const esquerda = moveEsquerda ? ponteiroLocal.x : 0;
  const direita = moveDireita ? ponteiroLocal.x : w;
  const topo = moveTopo ? ponteiroLocal.y : 0;
  const baixo = moveBaixo ? ponteiroLocal.y : h;

  // Mínimo de 4 px: evita escala zero ou negativa, que apagaria a camada.
  let largura = Math.max(4, direita - esquerda);
  let altura = Math.max(4, baixo - topo);

  if (proporcional && fonteW > 0 && fonteH > 0) {
    const escalaXBruta = largura / fonteW;
    const escalaYBruta = altura / fonteH;

    let escala: number;
    if (moveEsquerda || moveDireita) {
      // Canto (dois eixos) -> o eixo que mais variou manda.
      // Lado horizontal (um eixo) -> o próprio eixo manda.
      escala =
        moveTopo || moveBaixo
          ? Math.abs(escalaXBruta - 1) >= Math.abs(escalaYBruta - 1)
            ? escalaXBruta
            : escalaYBruta
          : escalaXBruta;
    } else {
      escala = escalaYBruta;
    }

    largura = Math.max(4, fonteW * escala);
    altura = Math.max(4, fonteH * escala);
  }

  // Reposiciona a caixa na prancha mantendo a âncora fixa.
  const ancoraLocalNova = pontoAncora(alca, largura, altura);
  const deslocamento = girar(
    {
      x: ancoraLocalNova.x - largura / 2,
      y: ancoraLocalNova.y - altura / 2,
    },
    g.angulo
  );
  const centroNovo = {
    x: ancoraPrancha.x - deslocamento.x,
    y: ancoraPrancha.y - deslocamento.y,
  };

  return {
    x: centroNovo.x - largura / 2,
    y: centroNovo.y - altura / 2,
    largura,
    altura,
    escalaX: fonteW > 0 ? largura / fonteW : 1,
    escalaY: fonteH > 0 ? altura / fonteH : 1,
  };
}

/**
 * Caixa alinhada aos eixos que envolve a camada já girada.
 * Usada pelo "Encaixar na prancha": encaixar a caixa reta deixaria
 * a imagem girada transbordando os cantos.
 */
export function caixaEnvolvente(
  largura: number,
  altura: number,
  angulo: number
): { largura: number; altura: number } {
  const rad = (angulo * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    largura: largura * c + altura * s,
    altura: largura * s + altura * c,
  };
}