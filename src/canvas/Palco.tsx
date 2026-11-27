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
export type Canto = "nw" | "ne" | "sw" | "se";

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

// Tamanho das alças em pixels de TELA. Constante, independente do zoom:
// alça que encolhe junto com a imagem fica impossível de acertar.
const TAMANHO_ALCA = 8;
const RAIO_ACERTO = 12;

// Estado de um arraste de transformação em andamento.
type Arraste =
  | {
      tipo: "mover";
      inicio: Ponto; // coordenada da prancha onde o arraste começou
      camadaInicial: {
        x: number;
        y: number;
        escalaX: number;
        escalaY: number;
      };
    }
  | {
      tipo: "redimensionar";
      canto: Canto;
      caixaInicial: CaixaCamada;
      fonteW: number;
      fonteH: number;
    };

export default function Palco({
  prancha,
  versao,
  ferramenta,
  raioPincel,
  camadaAtivaId,
  caixaCamada,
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

      // --- Contorno e alças da camada (só na ferramenta Mover) ---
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

        // Alças sólidas nos quatro cantos.
        ctx.fillStyle = "#c98a5e";
        ctx.strokeStyle = "#141417";
        ctx.lineWidth = 1.5;
        for (const canto of CANTOS) {
          const p = cantoTela(canto, a, b);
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
  }, [prancha, versao, ferramenta, caixaCamada]);

  useEffect(() => {
    caminhoRef.current = [];
    retanguloRef.current = null;
    pintandoRef.current = false;
    arrasteRef.current = null;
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
      // O raio do pincel é escolhido em pixels de tela; vira raio na camada.
      raio: raioPincel / (escalaTela * ((camada.escalaX + camada.escalaY) / 2)),
    };
  }

  /**
   * Qual canto da camada está sob o ponteiro, se algum.
   * As alças são desenhadas em coordenada da ÁREA do palco, mas o mouse chega
   * em coordenada da JANELA. Sem subtrair a posição da área, o teste de acerto
   * compara sistemas diferentes e nunca encontra nada — era o defeito que
   * impedia o cursor de mudar e o redimensionamento de começar.
   */
  function cantoSob(clientX: number, clientY: number): Canto | null {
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

    for (const canto of CANTOS) {
      const p = cantoTela(canto, a, b);
      if (
        Math.abs(localX - p.x) <= RAIO_ACERTO &&
        Math.abs(localY - p.y) <= RAIO_ACERTO
      ) {
        return canto;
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

      const canto = cantoSob(evento.clientX, evento.clientY);

      if (canto) {
        const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
        if (!camada) return;

        const fonteW = caixaCamada.largura / camada.escalaX;
        const fonteH = caixaCamada.altura / camada.escalaY;
        if (fonteW <= 0 || fonteH <= 0) return;

        evento.currentTarget.setPointerCapture(evento.pointerId);
        arrasteRef.current = {
          tipo: "redimensionar",
          canto,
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
        onTransformar(camadaAtivaId, {
          x: arraste.camadaInicial.x + (base.x - arraste.inicio.x),
          y: arraste.camadaInicial.y + (base.y - arraste.inicio.y),
          escalaX: arraste.camadaInicial.escalaX,
          escalaY: arraste.camadaInicial.escalaY,
        });
        return;
      }

      // Cursor coerente com o canto que está sendo arrastado.
      area.style.cursor =
        arraste.canto === "nw" || arraste.canto === "se"
          ? "nwse-resize"
          : "nesw-resize";

      const r = calcularRedimensionamento(
        arraste.canto,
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
      const canto = cantoSob(evento.clientX, evento.clientY);
      if (canto === "nw" || canto === "se") {
        area.style.cursor = "nwse-resize";
      } else if (canto === "ne" || canto === "sw") {
        area.style.cursor = "nesw-resize";
      } else {
        const base = telaParaPrancha(evento.clientX, evento.clientY);
        area.style.cursor = base && dentroDaCaixa(base) ? "move" : "default";
      }
    } else {
      // Limpa o cursor que "mover" deixou gravado no estilo inline.
      // Sem esta linha, trocar para outra ferramenta mantém a seta de mover.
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

  // O cursor base depende da ferramenta. Em "mover" ele é ajustado no
  // movimento do ponteiro, conforme a zona sob o mouse.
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
// Ajudantes de canto e redimensionamento
// ---------------------------------------------------------------------------

const CANTOS: Canto[] = ["nw", "ne", "sw", "se"];

function cantoTela(canto: Canto, a: Ponto, b: Ponto): Ponto {
  const esquerda = canto === "nw" || canto === "sw";
  const topo = canto === "nw" || canto === "ne";
  return {
    x: esquerda ? a.x : b.x,
    y: topo ? a.y : b.y,
  };
}

/**
 * Calcula a nova caixa ao arrastar um canto.
 * O canto oposto fica fixo (âncora) — é o comportamento esperado em editores.
 * Com "proporcional" verdadeiro, a largura e a altura mantêm a proporção
 * original da imagem, usando a maior variação como referência.
 */
function calcularRedimensionamento(
  canto: Canto,
  inicial: CaixaCamada,
  ponteiro: Ponto,
  proporcional: boolean,
  fonteW: number,
  fonteH: number
): CaixaCamada & { escalaX: number; escalaY: number } {
  const direita = inicial.x + inicial.largura;
  const baixo = inicial.y + inicial.altura;

  let esquerda = inicial.x;
  let topo = inicial.y;
  let direitaFinal = direita;
  let baixoFinal = baixo;

  if (canto === "nw" || canto === "sw") esquerda = ponteiro.x;
  else direitaFinal = ponteiro.x;

  if (canto === "nw" || canto === "ne") topo = ponteiro.y;
  else baixoFinal = ponteiro.y;

  // Mínimo de 4 px: evita escala zero ou negativa, que apagaria a camada.
  let largura = Math.max(4, direitaFinal - esquerda);
  let altura = Math.max(4, baixoFinal - topo);

  if (proporcional && fonteW > 0 && fonteH > 0) {
    const proporcao = fonteW / fonteH;

    if (largura / altura > proporcao) {
      altura = largura / proporcao;
    } else {
      largura = altura * proporcao;
    }

    // Reancora no canto oposto depois de ajustar a proporção.
    if (canto === "nw" || canto === "sw") esquerda = direitaFinal - largura;
    else direitaFinal = esquerda + largura;

    if (canto === "nw" || canto === "ne") topo = baixoFinal - altura;
    else baixoFinal = topo + altura;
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