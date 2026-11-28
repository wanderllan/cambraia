// src/core/receita.ts
// A Receita é o formato central do Cambraia: uma lista de passos legíveis,
// serializável em JSON e reaplicável em outra imagem.
// Domínio puro: não importa React nem toca no navegador.
//
// VERSÃO 2 — acrescenta o passo de transformação (posição, tamanho, rotação)
// e as dimensões da prancha de origem. Arquivos versão 1 continuam legíveis:
// são convertidos na leitura.

import type { Ajustes, Camada, Prancha } from "@/core/prancha";
import { AJUSTES_NEUTROS, atualizarCamada } from "@/core/prancha";

export const VERSAO_RECEITA = 2;

export type CampoAjuste = keyof Ajustes;

export interface TransformacaoReceita {
  x: number;
  y: number;
  escalaX: number;
  escalaY: number;
  angulo: number;
}

export interface OrigemReceita {
  largura: number;
  altura: number;
}

export type PassoReceita =
  | {
      tipo: "ajuste";
      camada: number;
      campo: CampoAjuste;
      de: number;
      para: number;
    }
  | { tipo: "opacidade"; camada: number; de: number; para: number }
  | { tipo: "visibilidade"; camada: number; de: boolean; para: boolean }
  | {
      tipo: "transformacao";
      camada: number;
      de: TransformacaoReceita;
      para: TransformacaoReceita;
    };

export interface Receita {
  versao: number;
  nome: string;
  criadaEm: string;
  passos: PassoReceita[];
  origem?: OrigemReceita;
}

export const ROTULO_CAMPO: Record<CampoAjuste, string> = {
  exposicao: "Exposição",
  contraste: "Contraste",
  saturacao: "Saturação",
  nitidez: "Nitidez",
};

export function receitaVazia(
  nome = "Receita sem nome",
  criadaEm = "",
  origem?: OrigemReceita
): Receita {
  return {
    versao: VERSAO_RECEITA,
    nome,
    criadaEm,
    passos: [],
    origem,
  };
}

// ---------------------------------------------------------------------------
// Comparação de transformação
// ---------------------------------------------------------------------------

// Tolerâncias: os valores vêm de movimento de mouse e passam por rotação,
// então comparar com "===" produziria diferenças de fração de pixel e
// criaria cartões que "não voltaram ao início" sendo que voltaram.
export function transformacoesIguais(
  a: TransformacaoReceita,
  b: TransformacaoReceita
): boolean {
  return (
    Math.abs(a.x - b.x) < 0.5 &&
    Math.abs(a.y - b.y) < 0.5 &&
    Math.abs(a.escalaX - b.escalaX) < 0.001 &&
    Math.abs(a.escalaY - b.escalaY) < 0.001 &&
    Math.abs(a.angulo - b.angulo) < 0.5
  );
}

function mudouPosicao(a: TransformacaoReceita, b: TransformacaoReceita): boolean {
  return Math.abs(a.x - b.x) >= 0.5 || Math.abs(a.y - b.y) >= 0.5;
}

function mudouEscala(a: TransformacaoReceita, b: TransformacaoReceita): boolean {
  return (
    Math.abs(a.escalaX - b.escalaX) >= 0.001 ||
    Math.abs(a.escalaY - b.escalaY) >= 0.001
  );
}

function mudouAngulo(a: TransformacaoReceita, b: TransformacaoReceita): boolean {
  return Math.abs(a.angulo - b.angulo) >= 0.5;
}

function descreverTransformacao(
  de: TransformacaoReceita,
  para: TransformacaoReceita
): string {
  const pos = mudouPosicao(de, para);
  const esc = mudouEscala(de, para);
  const ang = mudouAngulo(de, para);
  const quantos = [pos, esc, ang].filter(Boolean).length;

  if (quantos === 1) {
    if (pos) return `Posição ${Math.round(para.x)}, ${Math.round(para.y)}`;
    if (esc)
      return `Tamanho ${Math.round(para.escalaX * 100)}% × ${Math.round(
        para.escalaY * 100
      )}%`;
    return `Girar ${Math.round(para.angulo)}°`;
  }

  if (quantos === 2) {
    if (pos && esc) return "Mover e redimensionar";
    if (pos && ang) return "Mover e girar";
    return "Redimensionar e girar";
  }

  return "Transformação da camada";
}

/** Texto curto que aparece no cartão do histórico. */
export function descreverPasso(passo: PassoReceita): string {
  if (passo.tipo === "ajuste") {
    const rotulo = ROTULO_CAMPO[passo.campo];
    if (passo.campo === "nitidez") return `${rotulo} ${passo.para}`;
    return `${rotulo} ${passo.para > 0 ? "+" : ""}${passo.para}`;
  }
  if (passo.tipo === "opacidade") {
    return `Opacidade ${Math.round(passo.para * 100)}%`;
  }
  if (passo.tipo === "visibilidade") {
    return passo.para ? "Camada visível" : "Camada oculta";
  }
  return descreverTransformacao(passo.de, passo.para);
}

// ---------------------------------------------------------------------------
// Trilha de passos
// ---------------------------------------------------------------------------

function mesmoAlvo(a: PassoReceita, b: PassoReceita): boolean {
  if (a.tipo !== b.tipo) return false;
  if (a.tipo === "ajuste" && b.tipo === "ajuste") {
    return a.camada === b.camada && a.campo === b.campo;
  }
  if (a.tipo === "opacidade" && b.tipo === "opacidade") {
    return a.camada === b.camada;
  }
  if (a.tipo === "visibilidade" && b.tipo === "visibilidade") {
    return a.camada === b.camada;
  }
  if (a.tipo === "transformacao" && b.tipo === "transformacao") {
    return a.camada === b.camada;
  }
  return false;
}

/**
 * Funde dois passos no mesmo controle.
 * Devolve null quando o usuário voltou ao valor inicial: nesse caso
 * o cartão é removido em vez de virar um "nada aconteceu" no histórico.
 */
function fundir(a: PassoReceita, b: PassoReceita): PassoReceita | null {
  if (a.tipo === "ajuste" && b.tipo === "ajuste") {
    if (b.para === a.de) return null;
    return { ...a, para: b.para };
  }
  if (a.tipo === "opacidade" && b.tipo === "opacidade") {
    if (b.para === a.de) return null;
    return { ...a, para: b.para };
  }
  if (a.tipo === "visibilidade" && b.tipo === "visibilidade") {
    if (b.para === a.de) return null;
    return { ...a, para: b.para };
  }
  if (a.tipo === "transformacao" && b.tipo === "transformacao") {
    // Voltou exatamente ao ponto de partida do arraste: o cartão desaparece.
    if (transformacoesIguais(b.para, a.de)) return null;
    return { ...a, para: b.para };
  }
  return null;
}

export function adicionarPasso(receita: Receita, passo: PassoReceita): Receita {
  const ultimo = receita.passos[receita.passos.length - 1];

  if (ultimo && mesmoAlvo(ultimo, passo)) {
    const fundido = fundir(ultimo, passo);
    const anteriores = receita.passos.slice(0, -1);
    return {
      ...receita,
      passos: fundido ? [...anteriores, fundido] : anteriores,
    };
  }

  return { ...receita, passos: [...receita.passos, passo] };
}

export interface EstadoConsolidado {
  ajustes: Ajustes;
  opacidade: number;
  visivel: boolean;
  transformacao: TransformacaoReceita | null;
}

/** Reduz a trilha de cartões ao estado final de cada camada. */
export function consolidar(receita: Receita): Map<number, EstadoConsolidado> {
  const mapa = new Map<number, EstadoConsolidado>();

  const obter = (indice: number): EstadoConsolidado => {
    let estado = mapa.get(indice);
    if (!estado) {
      estado = {
        ajustes: { ...AJUSTES_NEUTROS },
        opacidade: 1,
        visivel: true,
        transformacao: null,
      };
      mapa.set(indice, estado);
    }
    return estado;
  };

  for (const passo of receita.passos) {
    const estado = obter(passo.camada);
    if (passo.tipo === "ajuste") {
      estado.ajustes = { ...estado.ajustes, [passo.campo]: passo.para };
    } else if (passo.tipo === "opacidade") {
      estado.opacidade = passo.para;
    } else if (passo.tipo === "visibilidade") {
      estado.visivel = passo.para;
    } else {
      estado.transformacao = passo.para;
    }
  }

  return mapa;
}

// ---------------------------------------------------------------------------
// Aplicação
// ---------------------------------------------------------------------------

/**
 * Fator para reaplicar a receita em prancha de tamanho diferente.
 * Se você tratar uma foto em 3000×2000 e aplicar a receita em 1200×800,
 * posições e tamanhos são multiplicados por 0,4 — senão a camada cairia
 * fora da prancha. A proporção é preservada usando o menor fator.
 */
function fatorDeOrigem(prancha: Prancha, receita: Receita): number {
  const o = receita.origem;
  if (!o || o.largura <= 0 || o.altura <= 0) return 1;
  return Math.min(prancha.largura / o.largura, prancha.altura / o.altura);
}

export interface ResultadoAplicacao {
  prancha: Prancha;
  aplicados: number;
  ignorados: number;
}

/**
 * Aplica a receita na prancha atual, por posição de camada.
 * Camada que não existe no destino é ignorada e contabilizada —
 * nunca inventamos uma camada para "fazer caber".
 */
export function aplicarReceita(
  prancha: Prancha,
  receita: Receita
): ResultadoAplicacao {
  const consolidado = consolidar(receita);
  const fator = fatorDeOrigem(prancha, receita);

  let resultado = prancha;
  let aplicados = 0;
  let ignorados = 0;

  for (const [indice, estado] of consolidado) {
    const camada = resultado.camadas[indice];
    if (!camada) {
      ignorados += 1;
      continue;
    }

    const mudanca: Partial<Camada> = {
      ajustes: { ...estado.ajustes },
      opacidade: estado.opacidade,
      visivel: estado.visivel,
    };

    if (estado.transformacao) {
      mudanca.x = estado.transformacao.x * fator;
      mudanca.y = estado.transformacao.y * fator;
      mudanca.escalaX = estado.transformacao.escalaX * fator;
      mudanca.escalaY = estado.transformacao.escalaY * fator;
      mudanca.angulo = estado.transformacao.angulo;
    }

    resultado = atualizarCamada(resultado, camada.id, mudanca);
    aplicados += 1;
  }

  return { prancha: resultado, aplicados, ignorados };
}

/**
 * Aplica a receita sobre uma prancha em estado LIMPO.
 * Reseta cor, opacidade e visibilidade, e devolve cada camada à sua
 * transformação de criação — informada pelo chamador, porque o domínio
 * não conhece o registro de pixels nem o de estado inicial.
 *
 * É isso que faz "desfazer" devolver exatamente o estado anterior,
 * em vez de deixar resíduo ou jogar a camada para o canto.
 */
export function aplicarReceitaSobreLimpo(
  prancha: Prancha,
  receita: Receita,
  inicialDe: (camadaId: string) => TransformacaoReceita | null
): Prancha {
  const fator = fatorDeOrigem(prancha, receita);

  const limpa: Prancha = {
    ...prancha,
    camadas: prancha.camadas.map((camada) => {
      const ini = inicialDe(camada.id);

      const base: Camada = {
        ...camada,
        visivel: true,
        opacidade: 1,
        ajustes: { ...AJUSTES_NEUTROS },
      };

      if (ini) {
        base.x = ini.x * fator;
        base.y = ini.y * fator;
        base.escalaX = ini.escalaX * fator;
        base.escalaY = ini.escalaY * fator;
        base.angulo = ini.angulo;
      }

      return base;
    }),
  };

  return aplicarReceita(limpa, receita).prancha;
}

/**
 * Devolve uma receita sem o último passo, junto com o passo removido.
 * O passo volta porque é ele que alimenta a pilha de refazer.
 */
export function tirarUltimoPasso(receita: Receita): {
  receita: Receita;
  removido: PassoReceita | null;
} {
  if (receita.passos.length === 0) {
    return { receita, removido: null };
  }

  return {
    receita: { ...receita, passos: receita.passos.slice(0, -1) },
    removido: receita.passos[receita.passos.length - 1],
  };
}

/**
 * Recoloca um passo no fim da receita, SEM fundir com o anterior.
 * A fusão existe para o arraste; refazer precisa do passo exato desfeito.
 */
export function recolocarPasso(
  receita: Receita,
  passo: PassoReceita
): Receita {
  return { ...receita, passos: [...receita.passos, passo] };
}

// ---------------------------------------------------------------------------
// Leitura de arquivo: nada entra no produto sem validação.
// ---------------------------------------------------------------------------

function numeroValido(v: unknown, min: number, max: number): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  if (v < min || v > max) return null;
  return v;
}

function validarTransformacao(bruto: unknown): TransformacaoReceita | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const t = bruto as Record<string, unknown>;

  const x = numeroValido(t.x, -100000, 100000);
  const y = numeroValido(t.y, -100000, 100000);
  const escalaX = numeroValido(t.escalaX, 0.001, 100);
  const escalaY = numeroValido(t.escalaY, 0.001, 100);
  const angulo = numeroValido(t.angulo, 0, 360);

  if (
    x === null ||
    y === null ||
    escalaX === null ||
    escalaY === null ||
    angulo === null
  ) {
    return null;
  }

  return { x, y, escalaX, escalaY, angulo };
}

function validarPasso(bruto: unknown): PassoReceita | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const p = bruto as Record<string, unknown>;

  const camada = numeroValido(p.camada, 0, 999);
  if (camada === null) return null;

  if (p.tipo === "ajuste") {
    const campo = p.campo;
    if (typeof campo !== "string" || !(campo in ROTULO_CAMPO)) return null;
    const min = campo === "nitidez" ? 0 : -100;
    const de = numeroValido(p.de, min, 100);
    const para = numeroValido(p.para, min, 100);
    if (de === null || para === null) return null;
    return { tipo: "ajuste", camada, campo: campo as CampoAjuste, de, para };
  }

  if (p.tipo === "opacidade") {
    const de = numeroValido(p.de, 0, 1);
    const para = numeroValido(p.para, 0, 1);
    if (de === null || para === null) return null;
    return { tipo: "opacidade", camada, de, para };
  }

  if (p.tipo === "visibilidade") {
    if (typeof p.de !== "boolean" || typeof p.para !== "boolean") return null;
    return { tipo: "visibilidade", camada, de: p.de, para: p.para };
  }

  if (p.tipo === "transformacao") {
    const de = validarTransformacao(p.de);
    const para = validarTransformacao(p.para);
    if (!de || !para) return null;
    return { tipo: "transformacao", camada, de, para };
  }

  return null;
}

export type LeituraReceita =
  | { ok: true; receita: Receita }
  | { ok: false; motivo: string };

export function lerReceita(texto: string): LeituraReceita {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return { ok: false, motivo: "O arquivo não é um JSON válido." };
  }

  if (typeof bruto !== "object" || bruto === null) {
    return {
      ok: false,
      motivo: "O conteúdo do arquivo não parece uma receita.",
    };
  }

  const obj = bruto as Record<string, unknown>;

  // Versão 1 continua aceita: é convertida para 2 na leitura.
  // Sem isso, todo arquivo que você já salvou deixaria de abrir.
  if (obj.versao !== 1 && obj.versao !== VERSAO_RECEITA) {
    return {
      ok: false,
      motivo: `Versão de receita não suportada (${String(
        obj.versao
      )}). Este app lê as versões 1 e ${VERSAO_RECEITA}.`,
    };
  }

  if (!Array.isArray(obj.passos)) {
    return { ok: false, motivo: "A receita não tem lista de passos." };
  }

  const passos: PassoReceita[] = [];
  for (const item of obj.passos) {
    const passo = validarPasso(item);
    if (!passo) {
      return {
        ok: false,
        motivo: "A receita contém um passo inválido e foi recusada inteira.",
      };
    }
    passos.push(passo);
  }

  let origem: OrigemReceita | undefined;
  if (typeof obj.origem === "object" && obj.origem !== null) {
    const o = obj.origem as Record<string, unknown>;
    const largura = numeroValido(o.largura, 1, 100000);
    const altura = numeroValido(o.altura, 1, 100000);
    if (largura !== null && altura !== null) {
      origem = { largura, altura };
    }
  }

  return {
    ok: true,
    receita: {
      versao: VERSAO_RECEITA,
      nome: typeof obj.nome === "string" ? obj.nome : "Receita importada",
      criadaEm:
        typeof obj.criadaEm === "string"
          ? obj.criadaEm
          : new Date().toISOString(),
      passos,
      origem,
    },
  };
}