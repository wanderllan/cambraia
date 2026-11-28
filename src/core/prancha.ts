// src/core/prancha.ts
// Domínio puro: NUNCA importa React nem toca no navegador.
// Descreve "o que a prancha é". Pixels não moram aqui.

export interface Ajustes {
  exposicao: number; // -100 a 100
  contraste: number; // -100 a 100
  saturacao: number; // -100 a 100
  nitidez: number;   // 0 a 100
}

export const AJUSTES_NEUTROS: Ajustes = {
  exposicao: 0,
  contraste: 0,
  saturacao: 0,
  nitidez: 0,
};

export interface Camada {
  id: string;
  nome: string;
  visivel: boolean;
  opacidade: number;
  ajustes: Ajustes;
  // x e y são o canto superior esquerdo da caixa SEM rotação.
  // A rotação acontece em torno do centro dessa caixa.
  // Manter essa semântica é o que faz angulo = 0 se comportar como antes.
  x: number;
  y: number;
  escalaX: number;
  escalaY: number;
  angulo: number; // graus, 0 a 359, sentido horário na tela
}

export interface Prancha {
  id: string;
  nome: string;
  largura: number;
  altura: number;
  camadas: Camada[]; // índice 0 = base; o último é a camada de cima
}

export function criarCamada(nome: string): Camada {
  return {
    id: crypto.randomUUID(),
    nome,
    visivel: true,
    opacidade: 1,
    ajustes: { ...AJUSTES_NEUTROS },
    x: 0,
    y: 0,
    escalaX: 1,
    escalaY: 1,
    angulo: 0,
  };
}

export function criarPranchaDeImagem(
  nomeArquivo: string,
  largura: number,
  altura: number
): Prancha {
  return {
    id: crypto.randomUUID(),
    nome: nomeArquivo,
    largura,
    altura,
    camadas: [criarCamada("Original")],
  };
}

/** Devolve uma NOVA prancha. Nunca muta a original. */
export function atualizarCamada(
  prancha: Prancha,
  camadaId: string,
  mudanca: Partial<Camada>
): Prancha {
  return {
    ...prancha,
    camadas: prancha.camadas.map((c) =>
      c.id === camadaId ? { ...c, ...mudanca } : c
    ),
  };
}

export function camadaTemAjuste(camada: Camada): boolean {
  const a = camada.ajustes;
  return (
    a.exposicao !== 0 ||
    a.contraste !== 0 ||
    a.saturacao !== 0 ||
    a.nitidez !== 0
  );
}

/** Descreve os ajustes em linguagem legível. Alimenta os cartões da Receita. */
export function descreverAjustes(camada: Camada): string[] {
  const a = camada.ajustes;
  const partes: string[] = [];
  if (a.exposicao !== 0)
    partes.push(`Exposição ${a.exposicao > 0 ? "+" : ""}${a.exposicao}`);
  if (a.contraste !== 0)
    partes.push(`Contraste ${a.contraste > 0 ? "+" : ""}${a.contraste}`);
  if (a.saturacao !== 0)
    partes.push(`Saturação ${a.saturacao > 0 ? "+" : ""}${a.saturacao}`);
  if (a.nitidez !== 0) partes.push(`Nitidez ${a.nitidez}`);
  return partes;
}