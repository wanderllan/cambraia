// src/canvas/Palco.tsx
"use client";

import { useEffect, useRef } from "react";
import type { PointerEvent as EventoPonteiro } from "react";
import type { Prancha } from "@/core/prancha";
import { renderizarPrancha } from "@/engine/renderizar";

export type Ferramenta =
  | "navegar"
  | "ocultar"
  | "revelar"
  | "laco"
  | "retangulo"
  | "varinha";

export type Ponto = { x: number; y: number };

type Props = {
  prancha: Prancha | null;
  versao: number;
  ferramenta: Ferramenta;
  raioPincel: number;
  camadaAtivaId: string | null;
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
};

export default function Palco({
  prancha,
  versao,
  ferramenta,
  raioPincel,
  camadaAtivaId,
  onPintar,
  onPoligono,
  onRetangulo,
  onVarinha,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);

  // Guarda a função de desenho para poder redesenhar de fora do efeito
  // (durante o arraste da seleção, por exemplo).
  const desenharRef = useRef<() => void>(() => {});

  // Como a prancha está posicionada na tela, para converter coordenadas.
  const ajusteRef = useRef({ escala: 1, x: 0, y: 0 });

  const pintandoRef = useRef(false);
  const ultimoRef = useRef<{ x: number; y: number } | null>(null);

  // Seleção em andamento, em coordenadas da PRANCHA (não da tela).
  // Guardar em coordenada da prancha faz a prévia continuar correta
  // se a janela for redimensionada no meio do traço.
  const caminhoRef = useRef<Ponto[]>([]);
  const retanguloRef = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(
    null
  );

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

      // Prévia da seleção em andamento, por cima de tudo.
      const pontos = caminhoRef.current;
      const rect = retanguloRef.current;
      const paraTelaLocal = (ponto: Ponto): Ponto => ({
        x: x + ponto.x * escala,
        y: y + ponto.y * escala,
      });

      if (pontos.length > 1 || rect) {
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#c98a5e";
        ctx.fillStyle = "rgba(201,138,94,0.14)";

        if (pontos.length > 1) {
          const primeiro = paraTelaLocal(pontos[0]);
          ctx.beginPath();
          ctx.moveTo(primeiro.x, primeiro.y);
          for (let i = 1; i < pontos.length; i++) {
            const p = paraTelaLocal(pontos[i]);
            ctx.lineTo(p.x, p.y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        if (rect) {
          const a = paraTelaLocal({
            x: Math.min(rect.x0, rect.x1),
            y: Math.min(rect.y0, rect.y1),
          });
          const b = paraTelaLocal({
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
  }, [prancha, versao]);

  // Trocar de ferramenta cancela seleção em andamento.
  useEffect(() => {
    caminhoRef.current = [];
    retanguloRef.current = null;
    pintandoRef.current = false;
    desenharRef.current();
  }, [ferramenta]);

  /** Coordenada da prancha -> coordenada da tela (CSS). */
  /*function paraTela(ponto: Ponto): Ponto {
    const { escala, x, y } = ajusteRef.current;
    return { x: x + ponto.x * escala, y: y + ponto.y * escala };
  }
  */

  /** Clique do mouse -> coordenada da prancha. */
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

  /** Clique do mouse -> coordenada de dentro da imagem da camada (pincel). */
  function paraCamada(clientX: number, clientY: number) {
    const base = telaParaPrancha(clientX, clientY);
    if (!base || !prancha || !camadaAtivaId) return null;

    const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
    if (!camada || camada.escala <= 0) return null;

    const escalaTela = ajusteRef.current.escala;

    return {
      x: (base.x - camada.x) / camada.escala,
      y: (base.y - camada.y) / camada.escala,
      raio: raioPincel / (escalaTela * camada.escala),
    };
  }

  function aoDescer(evento: EventoPonteiro<HTMLDivElement>) {
    if (!prancha || ferramenta === "navegar") return;

    const base = telaParaPrancha(evento.clientX, evento.clientY);
    if (!base) return;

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
      retanguloRef.current = {
        x0: base.x,
        y0: base.y,
        x1: base.x,
        y1: base.y,
      };
      desenharRef.current();
      return;
    }

    // Pincel: ocultar ou revelar.
    const pincel = paraCamada(evento.clientX, evento.clientY);
    if (!pincel) return;

    evento.currentTarget.setPointerCapture(evento.pointerId);
    pintandoRef.current = true;
    ultimoRef.current = { x: pincel.x, y: pincel.y };

    const modo = ferramenta === "revelar" ? "revelar" : "ocultar";
    onPintar(camadaAtivaId, pincel.x, pincel.y, pincel.raio, modo, null);
  }

  function aoMover(evento: EventoPonteiro<HTMLDivElement>) {
    if (!pintandoRef.current || !prancha) return;
    if (ferramenta === "navegar" || ferramenta === "varinha") return;

    const base = telaParaPrancha(evento.clientX, evento.clientY);
    if (!base) return;

    if (ferramenta === "laco") {
      const pontos = caminhoRef.current;
      const ultimo = pontos[pontos.length - 1];
      // Evita milhares de pontos quase iguais. O limite é em pixels de tela.
      const limite = 1.5 / Math.max(ajusteRef.current.escala, 0.0001);

      if (!ultimo || Math.abs(base.x - ultimo.x) + Math.abs(base.y - ultimo.y) > limite) {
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
    onPintar(camadaAtivaId, pincel.x, pincel.y, pincel.raio, modo, ultimoRef.current);
    ultimoRef.current = { x: pincel.x, y: pincel.y };
  }

  function aoSoltar() {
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

      // Retângulo pequeno demais costuma ser clique acidental.
      if (largura >= 2 && altura >= 2) onRetangulo(x, y, largura, altura);
    }
  }

  const cursor =
    ferramenta === "navegar"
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
      className={`relative flex-1 overflow-hidden bg-[#141417] ${cursor}`}
    >
      <canvas ref={canvasRef} className="block touch-none" />
      {!prancha && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="text-sm text-neutral-500">
            Nenhuma prancha aberta. Use Abrir imagem.
          </p>
        </div>
      )}
    </div>
  );
}