// src/core/receita.ts
// A Receita é o formato central do Cambraia: uma lista de passos legíveis,
// serializável em JSON e reaplicável em outra imagem.
// Domínio puro: não importa React nem toca no navegador.

import type { Ajustes, Prancha } from "@/core/prancha";
import { AJUSTES_NEUTROS, atualizarCamada } from "@/core/prancha";

export const VERSAO_RECEITA = 1;

export type CampoAjuste = keyof Ajustes;

export type PassoReceita =
  | { tipo: "ajuste"; camada: number; campo: CampoAjuste; de: number; para: number }
  | { tipo: "opacidade"; camada: number; de: number; para: number }
  | { tipo: "visibilidade"; camada: number; de: boolean; para: boolean };

export interface Receita {
  versao: number;
  nome: string;
  criadaEm: string; // ISO 8601
  passos: PassoReceita[];
}

export const ROTULO_CAMPO: Record<CampoAjuste, string> = {
  exposicao: "Exposição",
  contraste: "Contraste",
  saturacao: "Saturação",
  nitidez: "Nitidez",
};

/**
 * Cria uma receita sem passos.
 * A data NÃO é gerada aqui de propósito: esta função é chamada como valor
 * inicial de estado React, e no Next.js 16 esse valor é calculado também no
 * servidor durante o build. `new Date()` ali quebra o build.
 * Quem chama é responsável por informar a data a partir de um evento.
 */
export function receitaVazia(
  nome = "Receita sem nome",
  criadaEm = ""
): Receita {
  return {
    versao: VERSAO_RECEITA,
    nome,
    criadaEm,
    passos: [],
  };
}

/** Texto curto que aparece no cartão do histórico. */
export function descreverPasso(passo: PassoReceita): string {
  if (passo.tipo === "ajuste") {
    const rotulo = ROTULO_CAMPO[passo.campo];
    // Nitidez nunca é negativa: o sinal "+" só faz sentido nos ajustes bipolares.
    if (passo.campo === "nitidez") return `${rotulo} ${passo.para}`;
    return `${rotulo} ${passo.para > 0 ? "+" : ""}${passo.para}`;
  }
  if (passo.tipo === "opacidade") {
    return `Opacidade ${Math.round(passo.para * 100)}%`;
  }
  return passo.para ? "Camada visível" : "Camada oculta";
}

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
}

/** Reduz a trilha de cartões ao estado final de cada camada. */
export function consolidar(receita: Receita): Map<number, EstadoConsolidado> {
  const mapa = new Map<number, EstadoConsolidado>();

  const obter = (indice: number): EstadoConsolidado => {
    let estado = mapa.get(indice);
    if (!estado) {
      estado = { ajustes: { ...AJUSTES_NEUTROS }, opacidade: 1, visivel: true };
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
    } else {
      estado.visivel = passo.para;
    }
  }

  return mapa;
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

  let resultado = prancha;
  let aplicados = 0;
  let ignorados = 0;

  for (const [indice, estado] of consolidado) {
    const camada = resultado.camadas[indice];
    if (!camada) {
      ignorados += 1;
      continue;
    }
    resultado = atualizarCamada(resultado, camada.id, {
      ajustes: { ...estado.ajustes },
      opacidade: estado.opacidade,
      visivel: estado.visivel,
    });
    aplicados += 1;
  }

  return { prancha: resultado, aplicados, ignorados };
}

// ---------------------------------------------------------------------------
// Leitura de arquivo: nada entra no produto sem validação.
// ---------------------------------------------------------------------------

function numeroValido(v: unknown, min: number, max: number): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  if (v < min || v > max) return null;
  return v;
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
    return { ok: false, motivo: "O conteúdo do arquivo não parece uma receita." };
  }

  const obj = bruto as Record<string, unknown>;

  if (obj.versao !== VERSAO_RECEITA) {
    return {
      ok: false,
      motivo: `Versão de receita não suportada (${String(
        obj.versao
      )}). Este app lê a versão ${VERSAO_RECEITA}.`,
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
    },
  };
}

/**
 * Aplica a receita sobre uma prancha em estado LIMPO.
 * Zera ajustes, opacidade e visibilidade de todas as camadas antes de aplicar
 * o consolidado. É o que faz "desfazer" devolver exatamente o estado anterior,
 * em vez de deixar resíduo dos passos que foram removidos.
 */
export function aplicarReceitaSobreLimpo(
  prancha: Prancha,
  receita: Receita
): Prancha {
  const limpa: Prancha = {
    ...prancha,
    camadas: prancha.camadas.map((camada) => ({
      ...camada,
      visivel: true,
      opacidade: 1,
      ajustes: { ...AJUSTES_NEUTROS },
    })),
  };

  return aplicarReceita(limpa, receita).prancha;
}

/**
 * Devolve uma receita sem o último passo, junto com o passo removido.
 * O passo volta para quem chamou porque é ele que alimenta a pilha de refazer.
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
 * A fusão existe para o arraste do slider; refazer precisa do passo exato
 * que foi desfeito, senão dois cliques em "refazer" viram um só.
 */
export function recolocarPasso(
  receita: Receita,
  passo: PassoReceita
): Receita {
  return { ...receita, passos: [...receita.passos, passo] };
}