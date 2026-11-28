// src/engine/renderizar.ts
// Compõe a prancha: cada camada visível, na ordem, com opacidade,
// ajustes de cor, versão nítida, máscara e rotação.
// Nada altera os pixels originais.

import type { Ajustes, Prancha } from "@/core/prancha";
import { obterFonte } from "@/engine/fontes";
import { obterNitidez } from "@/engine/nitidez";
import { obterMascara } from "@/engine/mascaras";

let telaComposta: HTMLCanvasElement | null = null;
let telaCamada: HTMLCanvasElement | null = null;

function obterTela(
  atual: HTMLCanvasElement | null,
  largura: number,
  altura: number
): HTMLCanvasElement {
  const tela = atual ?? document.createElement("canvas");
  if (tela.width !== largura) tela.width = largura;
  if (tela.height !== altura) tela.height = altura;
  return tela;
}

export function filtroCss(a: Ajustes): string {
  const brilho = 1 + (a.exposicao / 100) * 0.6;
  const contraste = 1 + (a.contraste / 100) * 0.6;
  const saturacao = 1 + a.saturacao / 100;
  return `brightness(${brilho}) contrast(${contraste}) saturate(${saturacao})`;
}

export function renderizarPrancha(prancha: Prancha): HTMLCanvasElement {
  telaComposta = obterTela(telaComposta, prancha.largura, prancha.altura);
  const ctx = telaComposta.getContext("2d");
  if (!ctx) return telaComposta;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = "none";
  ctx.clearRect(0, 0, prancha.largura, prancha.altura);

  for (const camada of prancha.camadas) {
    if (!camada.visivel || camada.opacidade <= 0) continue;

    const original = obterFonte(camada.id);
    if (!original) continue;

    const nitida = obterNitidez(camada.id, camada.ajustes.nitidez);
    const fonte = nitida ?? original;

    const mascara = obterMascara(camada.id);

    const largura = fonte.width * camada.escalaX;
    const altura = fonte.height * camada.escalaY;

    if (largura <= 0 || altura <= 0) continue;

    // Constante local: o TypeScript consegue garantir que não é null
    // na hora do drawImage. Uma variável de módulo ele não garante.
    let telaComMascara: HTMLCanvasElement | null = null;

    if (mascara) {
      telaCamada = obterTela(telaCamada, fonte.width, fonte.height);
      const ctxCamada = telaCamada.getContext("2d");
      if (!ctxCamada) continue;

      ctxCamada.setTransform(1, 0, 0, 1, 0, 0);
      ctxCamada.globalCompositeOperation = "source-over";
      ctxCamada.globalAlpha = 1;
      ctxCamada.filter = "none";
      ctxCamada.clearRect(0, 0, fonte.width, fonte.height);

      ctxCamada.filter = filtroCss(camada.ajustes);
      ctxCamada.drawImage(fonte, 0, 0);
      ctxCamada.filter = "none";

      ctxCamada.globalCompositeOperation = "destination-out";
      ctxCamada.drawImage(mascara, 0, 0, fonte.width, fonte.height);
      ctxCamada.globalCompositeOperation = "source-over";

      telaComMascara = telaCamada;
    }

    // save/restore por camada: a rotação altera a matriz do contexto e,
    // sem isolar, contaminaria todas as camadas seguintes.
    ctx.save();
    ctx.globalAlpha = camada.opacidade;

    const temRotacao = camada.angulo !== 0;

    if (temRotacao) {
      const cx = camada.x + largura / 2;
      const cy = camada.y + altura / 2;
      ctx.translate(cx, cy);
      ctx.rotate((camada.angulo * Math.PI) / 180);
    }

    if (telaComMascara) {
      ctx.filter = "none";
      if (temRotacao) {
        ctx.drawImage(
          telaComMascara,
          -largura / 2,
          -altura / 2,
          largura,
          altura
        );
      } else {
        ctx.drawImage(telaComMascara, camada.x, camada.y, largura, altura);
      }
    } else {
      ctx.filter = filtroCss(camada.ajustes);
      if (temRotacao) {
        ctx.drawImage(fonte, -largura / 2, -altura / 2, largura, altura);
      } else {
        ctx.drawImage(fonte, camada.x, camada.y, largura, altura);
      }
    }

    ctx.restore();
  }

  ctx.globalAlpha = 1;
  ctx.filter = "none";
  return telaComposta;
}