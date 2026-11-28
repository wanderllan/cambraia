// src/canvas/Palco.tsx
"use client";

import { useEffect, useRef } from "react";
import type { PointerEvent as EventoPonteiro } from "react";
import type { Prancha } from "@/core/prancha";
import { renderizarPrancha } from "@/engine/renderizar";
import {
  centroDaCamada,
  localParaPrancha,
  normalizarAngulo,
  pontoDaAlca,
  pranchaParaLocal,
  redimensionar,
} from "@/canvas/geometria";
import type { Alca, GeometriaCamada, Ponto } from "@/canvas/geometria";

export type { Ponto, Alca };

export type Ferramenta =
  | "navegar"
  | "mover"
  | "ocultar"
  | "revelar"
  | "laco"
  | "retangulo"
  | "varinha";

export interface Transformacao {
  x: number;
  y: number;
  escalaX: number;
  escalaY: number;
  angulo: number;
}

export interface CaixaCamada {
  x: number;
  y: number;
  largura: number;
  altura: number;
  angulo?: number; // ausente nas caixas de referência do ímã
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
  onTransformacaoFinalizada: (
    camadaId: string,
    de: Transformacao,
    para: Transformacao
  ) => void;
};

const ALCAS: Alca[] = ["nw", "ne", "se", "sw", "n", "s", "e", "w"];

// Medidas em pixels de TELA: alça que encolhe junto com a imagem é inacertável.
const TAMANHO_ALCA = 8;
const RAIO_ACERTO = 12;
const RAIO_ALCA_GIRO = 6;
const DISTANCIA_ALCA_GIRO = 28;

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
      inicial: Transformacao;
    }
  | {
      tipo: "redimensionar";
      alca: Alca;
      geometriaInicial: GeometriaCamada;
      fonteW: number;
      fonteH: number;
      inicial: Transformacao;
    }
  | {
      tipo: "rotacionar";
      centro: Ponto;
      anguloInicial: number;
      inicioPonteiro: number;
      inicial: Transformacao;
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
  onTransformacaoFinalizada,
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
  const guiasRef = useRef<Guias>(GUIAS_VAZIAS);
  // Última transformação aplicada durante o arraste. Lida no "soltar" para
  // registrar o passo sem depender de o React já ter propagado o estado.
  const transformacaoAtualRef = useRef<Transformacao | null>(null);

  // Geometria da camada selecionada, em unidades da prancha.
  const geometria: GeometriaCamada | null = caixaCamada
    ? {
        x: caixaCamada.x,
        y: caixaCamada.y,
        largura: caixaCamada.largura,
        altura: caixaCamada.altura,
        angulo: caixaCamada.angulo ?? 0,
      }
    : null;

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

      // --- Guias do ímã ---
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

      // --- Contorno, alças e alça de girar ---
      if (ferramenta === "mover" && geometria) {
        const cantosLocal: Ponto[] = [
          { x: 0, y: 0 },
          { x: geometria.largura, y: 0 },
          { x: geometria.largura, y: geometria.altura },
          { x: 0, y: geometria.altura },
        ];
        const cantosTela = cantosLocal.map((p) =>
          paraTela(localParaPrancha(p, geometria))
        );

        ctx.save();
        ctx.strokeStyle = "#c98a5e";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(cantosTela[0].x, cantosTela[0].y);
        for (let i = 1; i < cantosTela.length; i++) {
          ctx.lineTo(cantosTela[i].x, cantosTela[i].y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);

        // Alças quadradas, seguindo a rotação.
        ctx.fillStyle = "#c98a5e";
        ctx.strokeStyle = "#141417";
        ctx.lineWidth = 1.5;
        for (const alca of ALCAS) {
          const p = paraTela(
            localParaPrancha(
              pontoDaAlca(alca, geometria.largura, geometria.altura),
              geometria
            )
          );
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

        // Haste e bolinha de girar, acima da borda superior já girada.
        const topoMeio = paraTela(
          localParaPrancha(
            pontoDaAlca("n", geometria.largura, geometria.altura),
            geometria
          )
        );
        const alcaGiro = paraTela(posicaoAlcaGiro(geometria));

        ctx.strokeStyle = "#c98a5e";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(topoMeio.x, topoMeio.y);
        ctx.lineTo(alcaGiro.x, alcaGiro.y);
        ctx.stroke();

        ctx.fillStyle = "#141417";
        ctx.strokeStyle = "#c98a5e";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(alcaGiro.x, alcaGiro.y, RAIO_ALCA_GIRO, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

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
    // "geometria" é derivada de caixaCamada, que já está na lista.
    // Incluí-la provocaria laço: o objeto é recriado a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  /** Coordenada de tela a partir da posição da alça de girar, na prancha. */
  function posicaoAlcaGiro(g: GeometriaCamada): Ponto {
    const centro = centroDaCamada(g);
    const topoMeio = localParaPrancha(
      pontoDaAlca("n", g.largura, g.altura),
      g
    );

    const dx = topoMeio.x - centro.x;
    const dy = topoMeio.y - centro.y;
    const comprimento = Math.hypot(dx, dy) || 1;

    const escalaTela = ajusteRef.current.escala || 1;
    const deslocamento = DISTANCIA_ALCA_GIRO / escalaTela;

    return {
      x: topoMeio.x + (dx / comprimento) * deslocamento,
      y: topoMeio.y + (dy / comprimento) * deslocamento,
    };
  }

  /** Converte para pixel da fonte, respeitando escala E rotação. */
  function paraCamada(clientX: number, clientY: number) {
    const base = telaParaPrancha(clientX, clientY);
    if (!base || !prancha || !camadaAtivaId || !geometria) return null;

    const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
    if (!camada || camada.escalaX <= 0 || camada.escalaY <= 0) return null;

    const local = pranchaParaLocal(base, geometria);
    const escalaTela = ajusteRef.current.escala;

    return {
      x: local.x / camada.escalaX,
      y: local.y / camada.escalaY,
      raio:
        raioPincel / (escalaTela * ((camada.escalaX + camada.escalaY) / 2)),
    };
  }

  /** Qual alça está sob o ponteiro. Trabalha em coordenada da ÁREA. */
  function alcaSob(clientX: number, clientY: number): Alca | null {
    const area = areaRef.current;
    if (!area || !geometria) return null;

    const r = area.getBoundingClientRect();
    const localX = clientX - r.left;
    const localY = clientY - r.top;

    for (const alca of ALCAS) {
      const p = paraTela(
        localParaPrancha(
          pontoDaAlca(alca, geometria.largura, geometria.altura),
          geometria
        )
      );
      if (
        Math.abs(localX - p.x) <= RAIO_ACERTO &&
        Math.abs(localY - p.y) <= RAIO_ACERTO
      ) {
        return alca;
      }
    }
    return null;
  }

  function sobreAlcaGiro(clientX: number, clientY: number): boolean {
    const area = areaRef.current;
    if (!area || !geometria) return false;

    const r = area.getBoundingClientRect();
    const p = paraTela(posicaoAlcaGiro(geometria));

    return (
      Math.hypot(clientX - r.left - p.x, clientY - r.top - p.y) <=
      RAIO_ACERTO
    );
  }

  function dentroDaCamada(ponto: Ponto): boolean {
    if (!geometria) return false;
    const local = pranchaParaLocal(ponto, geometria);
    return (
      local.x >= 0 &&
      local.x <= geometria.largura &&
      local.y >= 0 &&
      local.y <= geometria.altura
    );
  }

  function aoDescer(evento: EventoPonteiro<HTMLDivElement>) {
    if (!prancha || ferramenta === "navegar") return;

    const base = telaParaPrancha(evento.clientX, evento.clientY);
    if (!base) return;

    if (ferramenta === "mover") {
      if (!camadaAtivaId || !geometria) return;

      const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
      if (!camada) return;

      // Alça de girar tem prioridade: fica fora da caixa e não colide
      // com nenhuma das oito alças comuns.
      if (sobreAlcaGiro(evento.clientX, evento.clientY)) {
        const centro = centroDaCamada(geometria);
        evento.currentTarget.setPointerCapture(evento.pointerId);
        const inicialRot: Transformacao = {
          x: camada.x,
          y: camada.y,
          escalaX: camada.escalaX,
          escalaY: camada.escalaY,
          angulo: camada.angulo,
        };
        transformacaoAtualRef.current = inicialRot;
        arrasteRef.current = {
          tipo: "rotacionar",
          centro,
          anguloInicial: camada.angulo,
          inicioPonteiro:
            (Math.atan2(base.y - centro.y, base.x - centro.x) * 180) / Math.PI,
          inicial: inicialRot,
        };
        return;
      }

      const alca = alcaSob(evento.clientX, evento.clientY);

      if (alca) {
        const fonteW = geometria.largura / camada.escalaX;
        const fonteH = geometria.altura / camada.escalaY;
        if (fonteW <= 0 || fonteH <= 0) return;

        evento.currentTarget.setPointerCapture(evento.pointerId);
        const inicialRed: Transformacao = {
          x: camada.x,
          y: camada.y,
          escalaX: camada.escalaX,
          escalaY: camada.escalaY,
          angulo: camada.angulo,
        };
        transformacaoAtualRef.current = inicialRed;
        arrasteRef.current = {
          tipo: "redimensionar",
          alca,
          geometriaInicial: { ...geometria },
          fonteW,
          fonteH,
          inicial: inicialRed,
        };
        return;
      }

      if (dentroDaCamada(base)) {
        evento.currentTarget.setPointerCapture(evento.pointerId);
        const inicialMov: Transformacao = {
          x: camada.x,
          y: camada.y,
          escalaX: camada.escalaX,
          escalaY: camada.escalaY,
          angulo: camada.angulo,
        };
        transformacaoAtualRef.current = inicialMov;
        arrasteRef.current = {
          tipo: "mover",
          inicio: base,
          camadaInicial: {
            x: camada.x,
            y: camada.y,
            escalaX: camada.escalaX,
            escalaY: camada.escalaY,
          },
          tamanho: { largura: geometria.largura, altura: geometria.altura },
          inicial: inicialMov,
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

    const arraste = arrasteRef.current;
    if (arraste && prancha && camadaAtivaId) {
      const base = telaParaPrancha(evento.clientX, evento.clientY);
      if (!base) return;

      const camada = prancha.camadas.find((c) => c.id === camadaAtivaId);
      if (!camada) return;

      if (arraste.tipo === "mover") {
        area.style.cursor = "grabbing";

        const brutoX = arraste.camadaInicial.x + (base.x - arraste.inicio.x);
        const brutoY = arraste.camadaInicial.y + (base.y - arraste.inicio.y);
        const { largura, altura } = arraste.tamanho;

        let x = brutoX;
        let y = brutoY;
        let guiaX: number | null = null;
        let guiaY: number | null = null;

        if (!evento.altKey) {
          const escalaTela = ajusteRef.current.escala || 1;
          const limiar = LIMIAR_IMA_TELA / escalaTela;

          const alvosX = [0, prancha.largura / 2, prancha.largura];
          const alvosY = [0, prancha.altura / 2, prancha.altura];

          for (const caixa of caixasReferencia) {
            alvosX.push(
              caixa.x,
              caixa.x + caixa.largura / 2,
              caixa.x + caixa.largura
            );
            alvosY.push(
              caixa.y,
              caixa.y + caixa.altura / 2,
              caixa.y + caixa.altura
            );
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

        const semMudanca = camada.x === x && camada.y === y;

        onTransformar(camadaAtivaId, {
          x,
          y,
          escalaX: arraste.camadaInicial.escalaX,
          escalaY: arraste.camadaInicial.escalaY,
          angulo: camada.angulo,
        });

        transformacaoAtualRef.current = {
          x,
          y,
          escalaX: arraste.camadaInicial.escalaX,
          escalaY: arraste.camadaInicial.escalaY,
          angulo: camada.angulo,
        };

        if (semMudanca) desenharRef.current();
        return;
      }

      if (arraste.tipo === "rotacionar") {
        area.style.cursor = "grabbing";

        const atual =
          (Math.atan2(
            base.y - arraste.centro.y,
            base.x - arraste.centro.x
          ) *
            180) /
          Math.PI;

        let novo = normalizarAngulo(
          arraste.anguloInicial + (atual - arraste.inicioPonteiro)
        );

        // Shift trava em múltiplos de 15°: 0, 15, 30, 45…
        if (evento.shiftKey) {
          novo = normalizarAngulo(Math.round(novo / 15) * 15);
        }

        transformacaoAtualRef.current = {
          x: camada.x,
          y: camada.y,
          escalaX: camada.escalaX,
          escalaY: camada.escalaY,
          angulo: novo,
        };

        onTransformar(camadaAtivaId, {
          x: camada.x,
          y: camada.y,
          escalaX: camada.escalaX,
          escalaY: camada.escalaY,
          angulo: novo,
        });
        return;
      }

      area.style.cursor = CURSOR_ALCA[arraste.alca];

      const r = redimensionar(
        arraste.alca,
        arraste.geometriaInicial,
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
        angulo: arraste.geometriaInicial.angulo,
      });

      transformacaoAtualRef.current = {
        x: r.x,
        y: r.y,
        escalaX: r.escalaX,
        escalaY: r.escalaY,
        angulo: arraste.geometriaInicial.angulo,
      };
      return;
    }

    // --- Cursor conforme a zona sob o ponteiro ---
    if (ferramenta === "mover") {
      if (sobreAlcaGiro(evento.clientX, evento.clientY)) {
        area.style.cursor = "grab";
      } else {
        const alca = alcaSob(evento.clientX, evento.clientY);
        if (alca) {
          area.style.cursor = CURSOR_ALCA[alca];
        } else {
          const base = telaParaPrancha(evento.clientX, evento.clientY);
          area.style.cursor = base && dentroDaCamada(base) ? "move" : "default";
        }
      }
    } else {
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
    const arraste = arrasteRef.current;

    if (arraste) {
      arrasteRef.current = null;
      guiasRef.current = GUIAS_VAZIAS;

      // Registra o passo no histórico AGORA, no fim do arraste.
      // Registrar a cada movimento encheria a Receita de cartões.
      const final = transformacaoAtualRef.current;
      if (camadaAtivaId && final && !mesmaTransformacao(arraste.inicial, final)) {
        onTransformacaoFinalizada(camadaAtivaId, arraste.inicial, final);
      }
      transformacaoAtualRef.current = null;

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
            Nenhuma prancha aberta. Use “Abrir imagem”.
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ímã de alinhamento
// ---------------------------------------------------------------------------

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
 * Duas transformações são "a mesma" quando a diferença é menor que meio
 * pixel / um milésimo de escala / meio grau. Comparar com "===" criaria
 * cartões de arraste que não saíram do lugar.
 */
function mesmaTransformacao(a: Transformacao, b: Transformacao): boolean {
  return (
    Math.abs(a.x - b.x) < 0.5 &&
    Math.abs(a.y - b.y) < 0.5 &&
    Math.abs(a.escalaX - b.escalaX) < 0.001 &&
    Math.abs(a.escalaY - b.escalaY) < 0.001 &&
    Math.abs(a.angulo - b.angulo) < 0.5
  );
}