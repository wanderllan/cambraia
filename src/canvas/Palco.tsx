// src/canvas/Palco.tsx
"use client";

import { useEffect, useRef } from "react";
import type { PointerEvent as EventoPonteiro } from "react";
import type { Prancha } from "@/core/prancha";
import { renderizarPrancha } from "@/engine/renderizar";

export type Ferramenta =
  | "navegar"
  | "mover"
  | "ocultar"
  | "revelar"
  | "laco"
  | "retangulo"
  | "varinha";

export type Ponto = { x: number; y: number };

// Oito alças: quatro cantos e quatro meios de lado.
// Os cantos vêm primeiro porque são testados antes no clique — em camadas
// pequenas as alças se sobrepõem e o canto deve ganhar a disputa.
export type Alca = "nw" | "ne" | "se" | "sw" | "n" | "s" | "e" | "w";

export interface Transformacao {
  x: number;
  y: number;
  escalaX: number;
  escalaY: number;
}

export interface CaixaCamada {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

type Props = {
  prancha: Prancha | null;
  versao: number;
  ferramenta: Ferramenta;
  raioPincel: number;
  camadaAtivaId: string | null;
  caixaCamada: CaixaCamada | null;
  caixasReferencia: CaixaCamada[];
  onPintar: (
    camadaId: string,
    x: number,
    y: number,
    raio: number,
    modo: "ocultar" | "revelar",
    anterior: Ponto | null
  ) => void;
  onPoligono: (pontos: Ponto[]) => void;
  onRetangulo: (x: number, y: number, largura: number, altura: number) => void;
  onVarinha: (x: number, y: number) => void;
  onTransformar: (camadaId: string, dados: Transformacao) => void;
};

const ALCAS: Alca[] = ["nw", "ne", "se", "sw", "n", "s", "e", "w"];

// Tamanho e área de acerto das alças em pixels de TELA. Constantes,
// independentes do zoom: alça que encolhe junto com a imagem é inacertável.
const TAMANHO_ALCA = 8;
const RAIO_ACERTO = 12;

// Distância, em pixels de tela, em que o ímã começa a puxar.
const LIMIAR_IMA_TELA = 6;

const CURSOR_ALCA: Record<Alca, string> = {
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
};

type Arraste =
  | {
      tipo: "mover";
      inicio: Ponto;
      camadaInicial: { x: number; y: number; escalaX: number; escalaY: number };
      tamanho: { largura: number; altura: number };
    }
  | {
      tipo: "redimensionar";
      alca: Alca;
      caixaInicial: CaixaCamada;
      fonteW: number;
      fonteH: number;
    };

type Guias = { verticais: number[]; horizontais: number[] };
const GUIAS_VAZIAS: Guias = { verticais: [], horizontais: [] };

export default function Palco({
  prancha,
  versao,
  ferramenta,
  raioPincel,
  camadaAtivaId,
  caixaCamada,
  caixasReferencia,
  onPintar,
  onPoligono,
  onRetangulo,
  onVarinha,
  onTransformar,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const desenharRef = useRef<() => void>(() => {});
  const ajusteRef = useRef({ escala: 1, x: 0, y: 0 });

  const pintandoRef = useRef(false);
  const ultimoRef = useRef<{ x: number; y: number } | null>(null);
  const caminhoRef = useRef<Ponto[]>([]);
  const retanguloRef = useRef<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);
  const arrasteRef = useRef<Arraste | null>(null);

  // Guias ativas do ímã, em coordenadas da prancha.
  // Ficam em ref e não em estado porque são lidas dentro do laço de desenho,
  // sem precisar provocar um render extra a cada movimento do mouse.
  const guiasRef = useRef<Guias>(GUIAS_VAZIAS);

  useEffect(() => {
    const canvas = canvasRef.current;
    const area = areaRef.current;
    if (!canvas || !area) return;

    let pedido = 0;

    const desenhar = () => {
      const dpr = window.devicePixelRatio || 1;
      const larguraCss = area.clientWidth;
      const alturaCss = area.clientHeight;

      canvas.width = Math.max(1, Math.floor(larguraCss * dpr));
      canvas.height = Math.max(1, Math.floor(alturaCss * dpr));
      canvas.style.width = `${larguraCss}px`;
      canvas.style.height = `${alturaCss}px`;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, larguraCss, alturaCss);

      if (!prancha) {
        ajusteRef.current = { escala: 1, x: 0, y: 0 };
        return;
      }

      const composta = renderizarPrancha(prancha);

      const escala = Math.min(
        larguraCss / prancha.largura,
        alturaCss / prancha.altura
      );
      const largura = prancha.largura * escala;
      const altura = prancha.altura * escala;
      const x = (larguraCss - largura) / 2;
      const y = (alturaCss - altura) / 2;

      ajusteRef.current = { escala, x, y };

      const TAM = 12;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, largura, altura);
      ctx.clip();
      for (let cy = 0; cy < altura; cy += TAM) {
        for (let cx = 0; cx < largura; cx += TAM) {
          const par = (Math.floor(cx / TAM) + Math.floor(cy / TAM)) % 2 === 0;
          ctx.fillStyle = par ? "#202024" : "#2a2a30";
          ctx.fillRect(x + cx, y + cy, TAM, TAM);
        }
      }
      ctx.restore();

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(composta, x, y, largura, altura);

      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, largura - 1, altura - 1);

      // --- Guias do ímã, atrás do contorno da camada ---
      const guias = guiasRef.current;
      if (guias.verticais.length > 0 || guias.horizontais.length > 0) {
        ctx.save();
        ctx.strokeStyle = "rgba(201,138,94,0.9)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);

        for (const gx of guias.verticais) {
          const topo = paraTela({ x: gx, y: 0 });
          const base = paraTela({ x: gx, y: prancha.altura });
          ctx.beginPath();
          ctx.moveTo(topo.x, topo.y);
          ctx.lineTo(base.x, base.y);
          ctx.stroke();
        }

        for (const gy of guias.horizontais) {
          const esq = paraTela({ x: 0, y: gy });
          const dir = paraTela({ x: prancha.largura, y: gy });
          ctx.beginPath();
          ctx.moveTo(esq.x, esq.y);
          ctx.lineTo(dir.x, dir.y);
          ctx.stroke();
        }

        ctx.restore();
      }

      // --- Contorno e alças da camada (ferramenta Mover) ---
      if (ferramenta === "mover" && caixaCamada) {
        const a = paraTela({ x: caixaCamada.x, y: caixaCamada.y });
        const b = paraTela({
          x: caixaCamada.x + caixaCamada.largura,
          y: caixaCamada.y + caixaCamada.altura,
        });

        ctx.save();
        ctx.strokeStyle = "#c98a5e";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 3]);
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.setLineDash([]);

        ctx.fillStyle = "#c98a5e";
        ctx.strokeStyle = "#141417";
        ctx.lineWidth = 1.5;
        for (const alca of ALCAS) {
          const p = alcaTela(alca, a, b);
          ctx.beginPath();
          ctx.rect(
            p.x - TAMANHO_ALCA / 2,
            p.y - TAMANHO_ALCA / 2,
            TAMANHO_ALCA,
            TAMANHO_ALCA
          );
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // --- Prévia da seleção em andamento ---
      const pontos = caminhoRef.current;
      const rect = retanguloRef.current;

      if (pontos.length > 1 || rect) {
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#c98a5e";
        ctx.fillStyle = "rgba(201,138,94,0.14)";

        if (pontos.length > 1) {
          const primeiro = paraTela(pontos[0]);
          ctx.beginPath();
          ctx.moveTo(primeiro.x, primeiro.y);
          for (let i = 1; i < pontos.length; i++) {
            const p = paraTela(pontos[i]);
            ctx.lineTo(p.x, p.y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        if (rect) {
          const a = paraTela({
            x: Math.min(rect.x0, rect.x1),
            y: Math.min(rect.y0, rect.y1),
          });
          const b = paraTela({
            x: Math.max(rect.x0, rect.x1),
            y: Math.max(rect.y0, rect.y1),
          });
          ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
          ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
        }

        ctx.restore();
      }
    };

    desenharRef.current = desenhar;

    const agendar = () => {
      cancelAnimationFrame(pedido);
      pedido = requestAnimationFrame(desenhar);
    };

    agendar();
    const observador = new ResizeObserver(agendar);
    observador.observe(area);

    return () => {
      observador.disconnect();
      cancelAnimationFrame(pedido);
    };
    // caixasReferencia NÃO entra aqui de propósito: o array é recriado a cada
    // render e provocaria um laço de redesenho. Ele só é lido nos manipuladores
    // de ponteiro, que já enxergam o valor atual.
  }, [prancha, versao, ferramenta, caixaCamada]);

  useEffect(() => {
    caminhoRef.current = [];
    retanguloRef.current = null;
    pintandoRef.current = false;
    arrasteRef.current = null;
    guiasRef.current = GUIAS_VAZIAS;
    desenharRef.current();
  }, [ferramenta]);

  function paraTela(ponto: Ponto): Ponto {
    const { escala, x, y } = ajusteRef.current;
    return { x: x + ponto.x * escala, y: y + ponto.y * escala };
  }

  function telaParaPrancha(clientX: number, clientY: number): Ponto | null {
    const area = areaRef.current;
    if (!area) return null;

    const { escala, x, y } = ajusteRef.current;
    if (escala <= 0) return null;

    const r = area.getBoundingClientRect();
    return {
      x: (clientX - r.left - x) / escala,
      y: (clientY - r.top - y) / escala,
    };
  }

  function paraCamada(clientX: number, clientY: number) {
    const base = telaParaPrancha(clientX, clientY);
    if (!base || !prancha || !camadaAtivaId) return null;

    const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
    if (!camada || camada.escalaX <= 0 || camada.escalaY <= 0) return null;

    const escalaTela = ajusteRef.current.escala;

    return {
      x: (base.x - camada.x) / camada.escalaX,
      y: (base.y - camada.y) / camada.escalaY,
      raio:
        raioPincel / (escalaTela * ((camada.escalaX + camada.escalaY) / 2)),
    };
  }

  /**
   * Qual alça está sob o ponteiro, se alguma.
   * As alças são desenhadas em coordenada da ÁREA do palco, mas o mouse chega
   * em coordenada da JANELA. Sem subtrair a posição da área, o teste compara
   * sistemas diferentes e nunca acerta.
   */
  function alcaSob(clientX: number, clientY: number): Alca | null {
    if (!caixaCamada) return null;

    const area = areaRef.current;
    if (!area) return null;

    const r = area.getBoundingClientRect();
    const localX = clientX - r.left;
    const localY = clientY - r.top;

    const a = paraTela({ x: caixaCamada.x, y: caixaCamada.y });
    const b = paraTela({
      x: caixaCamada.x + caixaCamada.largura,
      y: caixaCamada.y + caixaCamada.altura,
    });

    for (const alca of ALCAS) {
      const p = alcaTela(alca, a, b);
      if (
        Math.abs(localX - p.x) <= RAIO_ACERTO &&
        Math.abs(localY - p.y) <= RAIO_ACERTO
      ) {
        return alca;
      }
    }
    return null;
  }

  function dentroDaCaixa(ponto: Ponto): boolean {
    if (!caixaCamada) return false;
    return (
      ponto.x >= caixaCamada.x &&
      ponto.x <= caixaCamada.x + caixaCamada.largura &&
      ponto.y >= caixaCamada.y &&
      ponto.y <= caixaCamada.y + caixaCamada.altura
    );
  }

  function aoDescer(evento: EventoPonteiro<HTMLDivElement>) {
    if (!prancha || ferramenta === "navegar") return;

    const base = telaParaPrancha(evento.clientX, evento.clientY);
    if (!base) return;

    // --- Ferramenta Mover: alças primeiro, corpo depois ---
    if (ferramenta === "mover") {
      if (!camadaAtivaId || !caixaCamada) return;

      const alca = alcaSob(evento.clientX, evento.clientY);

      if (alca) {
        const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
        if (!camada) return;

        const fonteW = caixaCamada.largura / camada.escalaX;
        const fonteH = caixaCamada.altura / camada.escalaY;
        if (fonteW <= 0 || fonteH <= 0) return;

        evento.currentTarget.setPointerCapture(evento.pointerId);
        arrasteRef.current = {
          tipo: "redimensionar",
          alca,
          caixaInicial: { ...caixaCamada },
          fonteW,
          fonteH,
        };
        return;
      }

      if (dentroDaCaixa(base)) {
        const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
        if (!camada) return;

        evento.currentTarget.setPointerCapture(evento.pointerId);
        arrasteRef.current = {
          tipo: "mover",
          inicio: base,
          camadaInicial: {
            x: camada.x,
            y: camada.y,
            escalaX: camada.escalaX,
            escalaY: camada.escalaY,
          },
          tamanho: {
            largura: caixaCamada.largura,
            altura: caixaCamada.altura,
          },
        };
      }
      return;
    }

    if (ferramenta === "varinha") {
      onVarinha(base.x, base.y);
      return;
    }

    if (!camadaAtivaId) return;

    if (ferramenta === "laco") {
      evento.currentTarget.setPointerCapture(evento.pointerId);
      pintandoRef.current = true;
      caminhoRef.current = [base];
      desenharRef.current();
      return;
    }

    if (ferramenta === "retangulo") {
      evento.currentTarget.setPointerCapture(evento.pointerId);
      pintandoRef.current = true;
      retanguloRef.current = { x0: base.x, y0: base.y, x1: base.x, y1: base.y };
      desenharRef.current();
      return;
    }

    const pincel = paraCamada(evento.clientX, evento.clientY);
    if (!pincel) return;

    evento.currentTarget.setPointerCapture(evento.pointerId);
    pintandoRef.current = true;
    ultimoRef.current = { x: pincel.x, y: pincel.y };

    const modo = ferramenta === "revelar" ? "revelar" : "ocultar";
    onPintar(camadaAtivaId, pincel.x, pincel.y, pincel.raio, modo, null);
  }

  function aoMover(evento: EventoPonteiro<HTMLDivElement>) {
    const area = areaRef.current;
    if (!area) return;

    // --- Arraste de transformação em andamento ---
    const arraste = arrasteRef.current;
    if (arraste && prancha && camadaAtivaId) {
      const base = telaParaPrancha(evento.clientX, evento.clientY);
      if (!base) return;

      if (arraste.tipo === "mover") {
        area.style.cursor = "grabbing";

        const brutoX = arraste.camadaInicial.x + (base.x - arraste.inicio.x);
        const brutoY = arraste.camadaInicial.y + (base.y - arraste.inicio.y);

        const { largura, altura } = arraste.tamanho;

        let x = brutoX;
        let y = brutoY;
        let guiaX: number | null = null;
        let guiaY: number | null = null;

        // Alt durante o arraste desliga o ímã: caminho de escape para
        // quando o usuário quer encostar a camada de propósito fora da guia.
        if (!evento.altKey) {
          const escalaTela = ajusteRef.current.escala || 1;
          const limiar = LIMIAR_IMA_TELA / escalaTela;

          const alvosX = [0, prancha.largura / 2, prancha.largura];
          const alvosY = [0, prancha.altura / 2, prancha.altura];

          for (const caixa of caixasReferencia) {
            alvosX.push(caixa.x, caixa.x + caixa.largura / 2, caixa.x + caixa.largura);
            alvosY.push(caixa.y, caixa.y + caixa.altura / 2, caixa.y + caixa.altura);
          }

          const resultadoX = imaEm(
            [brutoX, brutoX + largura / 2, brutoX + largura],
            alvosX,
            limiar
          );
          const resultadoY = imaEm(
            [brutoY, brutoY + altura / 2, brutoY + altura],
            alvosY,
            limiar
          );

          x = brutoX + resultadoX.deslocamento;
          y = brutoY + resultadoY.deslocamento;
          guiaX = resultadoX.guia;
          guiaY = resultadoY.guia;
        }

        guiasRef.current = {
          verticais: guiaX === null ? [] : [guiaX],
          horizontais: guiaY === null ? [] : [guiaY],
        };

        const camadaAtual = prancha.camadas.find((c) => c.id === camadaAtivaId);
        const semMudanca =
          camadaAtual !== undefined && camadaAtual.x === x && camadaAtual.y === y;

        onTransformar(camadaAtivaId, {
          x,
          y,
          escalaX: arraste.camadaInicial.escalaX,
          escalaY: arraste.camadaInicial.escalaY,
        });

        // Se o ímã travou a camada exatamente onde ela já estava, nenhum
        // estado mudou e o React não redesenha. Forçamos o desenho aqui para
        // a guia aparecer mesmo assim.
        if (semMudanca) desenharRef.current();
        return;
      }

      area.style.cursor = CURSOR_ALCA[arraste.alca];

      const r = calcularRedimensionamento(
        arraste.alca,
        arraste.caixaInicial,
        base,
        evento.shiftKey,
        arraste.fonteW,
        arraste.fonteH
      );

      onTransformar(camadaAtivaId, {
        x: r.x,
        y: r.y,
        escalaX: r.escalaX,
        escalaY: r.escalaY,
      });
      return;
    }

    // --- Cursor conforme a zona sob o ponteiro (nenhum arraste ativo) ---
    if (ferramenta === "mover") {
      const alca = alcaSob(evento.clientX, evento.clientY);
      if (alca) {
        area.style.cursor = CURSOR_ALCA[alca];
      } else {
        const base = telaParaPrancha(evento.clientX, evento.clientY);
        area.style.cursor = base && dentroDaCaixa(base) ? "move" : "default";
      }
    } else {
      // Limpa o cursor que "mover" deixou gravado no estilo inline.
      area.style.cursor = "";
    }

    // --- Pintura e seleção ---
    if (!pintandoRef.current || !prancha) return;
    if (ferramenta === "navegar" || ferramenta === "varinha") return;

    const base = telaParaPrancha(evento.clientX, evento.clientY);
    if (!base) return;

    if (ferramenta === "laco") {
      const pontos = caminhoRef.current;
      const ultimo = pontos[pontos.length - 1];
      const limite = 1.5 / Math.max(ajusteRef.current.escala, 0.0001);

      if (
        !ultimo ||
        Math.abs(base.x - ultimo.x) + Math.abs(base.y - ultimo.y) > limite
      ) {
        pontos.push(base);
        desenharRef.current();
      }
      return;
    }

    if (ferramenta === "retangulo") {
      const r = retanguloRef.current;
      if (!r) return;
      retanguloRef.current = { ...r, x1: base.x, y1: base.y };
      desenharRef.current();
      return;
    }

    if (!camadaAtivaId) return;

    const pincel = paraCamada(evento.clientX, evento.clientY);
    if (!pincel) return;

    const modo = ferramenta === "revelar" ? "revelar" : "ocultar";
    onPintar(
      camadaAtivaId,
      pincel.x,
      pincel.y,
      pincel.raio,
      modo,
      ultimoRef.current
    );
    ultimoRef.current = { x: pincel.x, y: pincel.y };
  }

  function aoSoltar() {
    if (arrasteRef.current) {
      arrasteRef.current = null;
      // Limpa as guias e força o desenho: como a prancha não mudou,
      // nenhum render aconteceria e as linhas ficariam na tela.
      guiasRef.current = GUIAS_VAZIAS;
      desenharRef.current();
      return;
    }

    const estava = pintandoRef.current;
    pintandoRef.current = false;
    ultimoRef.current = null;

    if (!estava) return;

    if (ferramenta === "laco") {
      const pontos = caminhoRef.current;
      caminhoRef.current = [];
      desenharRef.current();
      if (pontos.length >= 3) onPoligono(pontos);
      return;
    }

    if (ferramenta === "retangulo") {
      const r = retanguloRef.current;
      retanguloRef.current = null;
      desenharRef.current();
      if (!r) return;

      const x = Math.min(r.x0, r.x1);
      const y = Math.min(r.y0, r.y1);
      const largura = Math.abs(r.x1 - r.x0);
      const altura = Math.abs(r.y1 - r.y0);

      if (largura >= 2 && altura >= 2) onRetangulo(x, y, largura, altura);
    }
  }

  const cursorBase =
    ferramenta === "navegar"
      ? ""
      : ferramenta === "mover"
        ? ""
        : ferramenta === "varinha"
          ? "cursor-copy"
          : "cursor-crosshair";

  return (
    <div
      ref={areaRef}
      onPointerDown={aoDescer}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
      className={`relative flex-1 overflow-hidden bg-[#141417] ${cursorBase}`}
    >
      <canvas ref={canvasRef} className="block touch-none" />
      {!prancha && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="text-sm text-neutral-500">
            Nenhuma prancha aberta. Use &quot;Abrir imagem&quot;.
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ajudantes de alça, ímã e redimensionamento
// ---------------------------------------------------------------------------

/** Posição da alça na tela, dadas as duas pontas da caixa. */
function alcaTela(alca: Alca, a: Ponto, b: Ponto): Ponto {
  const meioX = (a.x + b.x) / 2;
  const meioY = (a.y + b.y) / 2;

  switch (alca) {
    case "nw":
      return { x: a.x, y: a.y };
    case "n":
      return { x: meioX, y: a.y };
    case "ne":
      return { x: b.x, y: a.y };
    case "e":
      return { x: b.x, y: meioY };
    case "se":
      return { x: b.x, y: b.y };
    case "s":
      return { x: meioX, y: b.y };
    case "sw":
      return { x: a.x, y: b.y };
    case "w":
      return { x: a.x, y: meioY };
  }
}

/**
 * Ímã de um eixo.
 * Recebe os pontos que a camada oferece (esquerda, centro, direita) e as
 * linhas de referência. Devolve o deslocamento necessário para encostar e
 * qual guia usar — ou zero quando nada está perto o bastante.
 */
function imaEm(
  valores: number[],
  alvos: number[],
  limiar: number
): { deslocamento: number; guia: number | null } {
  let melhorDistancia = limiar + 1;
  let deslocamento = 0;
  let guia: number | null = null;

  for (const valor of valores) {
    for (const alvo of alvos) {
      const distancia = Math.abs(alvo - valor);
      if (distancia < melhorDistancia) {
        melhorDistancia = distancia;
        deslocamento = alvo - valor;
        guia = alvo;
      }
    }
  }

  if (melhorDistancia > limiar) return { deslocamento: 0, guia: null };
  return { deslocamento, guia };
}

/**
 * Calcula a nova caixa ao arrastar uma das oito alças.
 * As bordas opostas às alças ficam paradas (âncora).
 * Nas alças de lado, só um eixo se move; o outro permanece.
 * Com "proporcional", a escala é calculada pelo eixo que mudou e o outro
 * eixo acompanha, mantendo a forma da imagem.
 */
function calcularRedimensionamento(
  alca: Alca,
  inicial: CaixaCamada,
  ponteiro: Ponto,
  proporcional: boolean,
  fonteW: number,
  fonteH: number
): CaixaCamada & { escalaX: number; escalaY: number } {
  const moveEsquerda = alca === "nw" || alca === "w" || alca === "sw";
  const moveDireita = alca === "ne" || alca === "e" || alca === "se";
  const moveTopo = alca === "nw" || alca === "n" || alca === "ne";
  const moveBaixo = alca === "sw" || alca === "s" || alca === "se";

  let esquerda = inicial.x;
  let topo = inicial.y;
  let direita = inicial.x + inicial.largura;
  let baixo = inicial.y + inicial.altura;

  if (moveEsquerda) esquerda = ponteiro.x;
  if (moveDireita) direita = ponteiro.x;
  if (moveTopo) topo = ponteiro.y;
  if (moveBaixo) baixo = ponteiro.y;

  // Mínimo de 4 px: evita escala zero ou negativa, que apagaria a camada.
  let largura = Math.max(4, direita - esquerda);
  let altura = Math.max(4, baixo - topo);

  if (proporcional && fonteW > 0 && fonteH > 0) {
    const escalaXBruta = largura / fonteW;
    const escalaYBruta = altura / fonteH;

    let escala: number;
    if (moveEsquerda || moveDireita) {
      // Canto (dois eixos) → o eixo que mais variou manda.
      // Lado horizontal (um eixo) → o próprio eixo horizontal manda.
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

    // Reancora mantendo parada a borda oposta à alça arrastada.
    if (moveEsquerda) esquerda = direita - largura;
    else if (moveDireita) direita = esquerda + largura;
    else {
      const centro = (esquerda + direita) / 2;
      esquerda = centro - largura / 2;
      direita = centro + largura / 2;
    }

    if (moveTopo) topo = baixo - altura;
    else if (moveBaixo) baixo = topo + altura;
    else {
      const centro = (topo + baixo) / 2;
      topo = centro - altura / 2;
      baixo = centro + altura / 2;
    }
  }

  return {
    x: esquerda,
    y: topo,
    largura,
    altura,
    escalaX: fonteW > 0 ? largura / fonteW : 1,
    escalaY: fonteH > 0 ? altura / fonteH : 1,
  };
}