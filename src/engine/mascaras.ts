// src/engine/mascaras.ts
// Cada camada pode ter uma máscara: uma tela do tamanho da imagem onde
// o que está pintado é ESCONDIDO na hora da composição.
// O original nunca é alterado — apagar a máscara devolve tudo.

const mascaras = new Map<string, HTMLCanvasElement>();

export function obterMascara(camadaId: string): HTMLCanvasElement | null {
  return mascaras.get(camadaId) ?? null;
}

export function temMascara(camadaId: string): boolean {
  const tela = mascaras.get(camadaId);
  return !!tela;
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

/**
 * Pinta um polígono fechado na máscara (ferramenta laço).
 * Os pontos já vêm em coordenadas da camada.
 */
export function pintarPoligonoNaMascara(
  camadaId: string,
  largura: number,
  altura: number,
  pontos: { x: number; y: number }[]
): void {
  if (pontos.length < 3) return;

  const tela = garantirMascara(camadaId, largura, altura);
  const ctx = tela.getContext("2d");
  if (!ctx) return;

  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#ffffff";

  ctx.beginPath();
  ctx.moveTo(pontos[0].x, pontos[0].y);
  for (let i = 1; i < pontos.length; i++) {
    ctx.lineTo(pontos[i].x, pontos[i].y);
  }
  ctx.closePath();
  ctx.fill();
}

/** Pinta um retângulo na máscara (ferramenta retângulo). */
export function pintarRetanguloNaMascara(
  camadaId: string,
  largura: number,
  altura: number,
  x: number,
  y: number,
  larguraRetangulo: number,
  alturaRetangulo: number
): void {
  const tela = garantirMascara(camadaId, largura, altura);
  const ctx = tela.getContext("2d");
  if (!ctx) return;

  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, larguraRetangulo, alturaRetangulo);
}

/**
 * Aplica uma imagem pronta (saída da varinha) na máscara da camada.
 * A imagem precisa ter o mesmo tamanho da camada.
 */
export function aplicarCanvasNaMascara(
  camadaId: string,
  largura: number,
  altura: number,
  fonte: HTMLCanvasElement
): void {
  const tela = garantirMascara(camadaId, largura, altura);
  const ctx = tela.getContext("2d");
  if (!ctx) return;

  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(fonte, 0, 0, largura, altura);
}

/**
 * Cria a máscara de uma camada a partir de uma tela já pronta.
 * Usada só na restauração da sessão salva: o conteúdo vem do navegador,
 * então é copiado para uma tela própria — nunca guardamos a referência
 * recebida, para que o chamador não altere a máscara por acidente.
 */
export function definirMascara(
  camadaId: string,
  tela: HTMLCanvasElement
): void {
  const copia = document.createElement("canvas");
  copia.width = tela.width;
  copia.height = tela.height;

  const ctx = copia.getContext("2d");
  if (!ctx) return;

  ctx.drawImage(tela, 0, 0);
  mascaras.set(camadaId, copia);
}

/**
 * Inverte a máscara: o que estava escondido aparece, o que estava visível some.
 * É o atalho para "manter só o que eu selecionei".
 */
export function inverterMascara(camadaId: string): void {
  const tela = mascaras.get(camadaId);
  if (!tela) return;

  const copia = document.createElement("canvas");
  copia.width = tela.width;
  copia.height = tela.height;
  const ctxCopia = copia.getContext("2d");
  if (!ctxCopia) return;

  ctxCopia.fillStyle = "#ffffff";
  ctxCopia.fillRect(0, 0, copia.width, copia.height);
  // destination-out remove da área branca tudo que a máscara já cobria.
  ctxCopia.globalCompositeOperation = "destination-out";
  ctxCopia.drawImage(tela, 0, 0);

  const ctx = tela.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, tela.width, tela.height);
  ctx.drawImage(copia, 0, 0);
}


/**
 * Limpar a máscara agora REMOVE a máscara da camada, em vez de só apagar o
 * conteúdo. Assim o botão "Inverter" sabe que não há nada para inverter.
 */
export function limparMascara(camadaId: string): void {
  const tela = mascaras.get(camadaId);
  if (!tela) return;

  const ctx = tela.getContext("2d");
  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, tela.width, tela.height);
  }
  mascaras.delete(camadaId);
}

export function removerMascara(camadaId: string): void {
  mascaras.delete(camadaId);
}

export function limparMascaras(): void {
  mascaras.clear();
}