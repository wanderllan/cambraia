// src/engine/mascaras.ts
// Cada camada pode ter uma máscara: uma tela do tamanho da imagem onde
// o que está pintado é ESCONDIDO na hora da composição.
// O original nunca é alterado — apagar a máscara devolve tudo.

const mascaras = new Map<string, HTMLCanvasElement>();

export function obterMascara(camadaId: string): HTMLCanvasElement | null {
  return mascaras.get(camadaId) ?? null;
}

export function temMascara(camadaId: string): boolean {
  return mascaras.has(camadaId);
}

function garantirMascara(
  camadaId: string,
  largura: number,
  altura: number
): HTMLCanvasElement {
  const existente = mascaras.get(camadaId);
  if (existente && existente.width === largura && existente.height === altura) {
    return existente;
  }
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  mascaras.set(camadaId, tela);
  return tela;
}

export type ModoPincel = "ocultar" | "revelar";

/**
 * Pinta um traço na máscara, ligando o ponto anterior ao atual.
 * Sem essa ligação, mover o mouse rápido deixa uma sequência de bolinhas
 * em vez de um traço contínuo.
 */
export function pintarMascara(
  camadaId: string,
  largura: number,
  altura: number,
  x: number,
  y: number,
  raio: number,
  modo: ModoPincel,
  anterior: { x: number; y: number } | null
): void {
  const tela = garantirMascara(camadaId, largura, altura);
  const ctx = tela.getContext("2d");
  if (!ctx) return;

  // "ocultar" desenha na máscara; "revelar" apaga da máscara.
  ctx.globalCompositeOperation =
    modo === "ocultar" ? "source-over" : "destination-out";

  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = raio * 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (anterior) {
    ctx.beginPath();
    ctx.moveTo(anterior.x, anterior.y);
    ctx.lineTo(x, y);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, raio, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function limparMascara(camadaId: string): void {
  const tela = mascaras.get(camadaId);
  if (!tela) return;
  const ctx = tela.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, tela.width, tela.height);
}

export function removerMascara(camadaId: string): void {
  mascaras.delete(camadaId);
}

export function limparMascaras(): void {
  mascaras.clear();
}