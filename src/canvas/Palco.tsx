// src/canvas/Palco.tsx
"use client";

import { useEffect, useRef } from "react";

type Props = {
  bitmap: ImageBitmap | null;
};

export default function Palco({ bitmap }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const area = areaRef.current;
    if (!canvas || !area) return;

    const desenhar = () => {
      // devicePixelRatio evita imagem borrada em tela de alta densidade.
      const dpr = window.devicePixelRatio || 1;
      const larguraCss = area.clientWidth;
      const alturaCss = area.clientHeight;

      canvas.width = Math.max(1, Math.floor(larguraCss * dpr));
      canvas.height = Math.max(1, Math.floor(alturaCss * dpr));
      canvas.style.width = `${larguraCss}px`;
      canvas.style.height = `${alturaCss}px`;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Trabalha em coordenadas CSS; o dpr é aplicado de uma vez só.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, larguraCss, alturaCss);

      if (!bitmap) return;

      // "contain": a imagem inteira cabe, sem cortar e sem distorcer.
      const escala = Math.min(
        larguraCss / bitmap.width,
        alturaCss / bitmap.height
      );
      const largura = bitmap.width * escala;
      const altura = bitmap.height * escala;
      const x = (larguraCss - largura) / 2;
      const y = (alturaCss - altura) / 2;

      // Xadrez de transparência, desenhado apenas atrás da imagem.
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
      ctx.drawImage(bitmap, x, y, largura, altura);

      // Fio de borda: mostra onde a imagem termina e o palco começa.
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, largura - 1, altura - 1);
    };

    desenhar();

    // Redesenha quando a janela muda de tamanho.
    const observador = new ResizeObserver(desenhar);
    observador.observe(area);
    return () => observador.disconnect();
  }, [bitmap]);

  return (
    <div
      ref={areaRef}
      className="relative flex-1 overflow-hidden bg-[#141417]"
    >
      <canvas ref={canvasRef} className="block" />
      {!bitmap && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="text-sm text-neutral-500">
            Nenhuma prancha aberta. Clique em Abrir imagem
          </p>
        </div>
      )}
    </div>
  );
}