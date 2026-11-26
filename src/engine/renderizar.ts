// src/engine/renderizar.ts
// Compõe a prancha: cada camada visível, na ordem, com opacidade,
// ajustes de cor, versão nítida e máscara. Nada altera os pixels originais.

import type { Ajustes, Prancha } from "@/core/prancha";
import { obterFonte } from "@/engine/fontes";
import { obterNitidez } from "@/engine/nitidez";
import { obterMascara } from "@/engine/mascaras";

// Canvas reaproveitados: criar um canvas novo a cada quadro custa memória
// e provoca engasgo quando o usuário arrasta um controle.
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

    // Usa a versão nítida só se ela já foi calculada para o valor atual.
    const nítida = obterNitidez(camada.id, camada.ajustes.nitidez);
    const fonte = nítida ?? original;

    const mascara = obterMascara(camada.id);

    const largura = fonte.width * camada.escala;
    const altura = fonte.height * camada.escala;

    if (mascara) {
      // Caminho com máscara: monta a camada numa tela separada,
      // recorta pela máscara e só então desenha na composição.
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

      // destination-out remove da camada tudo que estiver pintado na máscara.
      ctxCamada.globalCompositeOperation = "destination-out";
      ctxCamada.drawImage(mascara, 0, 0, fonte.width, fonte.height);
      ctxCamada.globalCompositeOperation = "source-over";

      ctx.globalAlpha = camada.opacidade;
      ctx.filter = "none";
      ctx.drawImage(telaCamada, camada.x, camada.y, largura, altura);
    } else {
      ctx.globalAlpha = camada.opacidade;
      ctx.filter = filtroCss(camada.ajustes);
      ctx.drawImage(fonte, camada.x, camada.y, largura, altura);
    }
  }

  ctx.globalAlpha = 1;
  ctx.filter = "none";
  return telaComposta;
}