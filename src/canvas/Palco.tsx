// src/canvas/Palco.tsx
"use client";

import { useEffect, useRef } from "react";
import type { Prancha } from "@/core/prancha";
import { renderizarPrancha } from "@/engine/renderizar";

export type Ferramenta = "navegar" | "ocultar" | "revelar";

type Props = {
  prancha: Prancha | null;
  versao: number; // muda quando algo fora da prancha muda (máscara, nitidez)
  ferramenta: Ferramenta;
  raioPincel: number;
  camadaAtivaId: string | null;
  onPintar: (
    camadaId: string,
    x: number,
    y: number,
    raio: number,
    modo: "ocultar" | "revelar",
    anterior: { x: number; y: number } | null
  ) => void;
};

export default function Palco({
  prancha,
  versao,
  ferramenta,
  raioPincel,
  camadaAtivaId,
  onPintar,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);

  // Guarda como a prancha está posicionada na tela, para converter
  // o clique do mouse em coordenada da camada.
  const ajusteRef = useRef({ escala: 1, x: 0, y: 0 });

  const pintandoRef = useRef(false);
  const ultimoRef = useRef<{ x: number; y: number } | null>(null);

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
    };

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

  // Converte posição do mouse (tela) em posição dentro da imagem da camada.
  function converter(clientX: number, clientY: number) {
    const area = areaRef.current;
    if (!area || !prancha || !camadaAtivaId) return null;

    const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
    if (!camada) return null;

    const { escala, x, y } = ajusteRef.current;
    if (escala <= 0 || camada.escala <= 0) return null;

    const r = area.getBoundingClientRect();
    const px = (clientX - r.left - x) / escala; // tela -> prancha
    const py = (clientY - r.top - y) / escala;
    const lx = (px - camada.x) / camada.escala;  // prancha -> camada
    const ly = (py - camada.y) / camada.escala;

    // O raio do pincel é escolhido na tela; precisa virar raio na camada.
    const raio = raioPincel / (escala * camada.escala);

    return { x: lx, y: ly, raio };
  }

  function aoDescer(evento: React.PointerEvent<HTMLDivElement>) {
    if (ferramenta === "navegar" || !camadaAtivaId) return;
    const ponto = converter(evento.clientX, evento.clientY);
    if (!ponto) return;

    evento.currentTarget.setPointerCapture(evento.pointerId);
    pintandoRef.current = true;
    ultimoRef.current = { x: ponto.x, y: ponto.y };
    onPintar(camadaAtivaId, ponto.x, ponto.y, ponto.raio, ferramenta, null);
  }

  function aoMover(evento: React.PointerEvent<HTMLDivElement>) {
    if (!pintandoRef.current || !camadaAtivaId) return;
    if (ferramenta === "navegar") return;

    const ponto = converter(evento.clientX, evento.clientY);
    if (!ponto) return;

    onPintar(
      camadaAtivaId,
      ponto.x,
      ponto.y,
      ponto.raio,
      ferramenta,
      ultimoRef.current
    );
    ultimoRef.current = { x: ponto.x, y: ponto.y };
  }

  function aoSoltar() {
    pintandoRef.current = false;
    ultimoRef.current = null;
  }

  return (
    <div
      ref={areaRef}
      onPointerDown={aoDescer}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
      className={`relative flex-1 overflow-hidden bg-[#141417] ${
        ferramenta === "navegar" ? "" : "cursor-crosshair"
      }`}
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