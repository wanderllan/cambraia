// src/engine/persistencia.ts
// Guarda as pranchas abertas no próprio navegador (IndexedDB), para que
// recarregar a página não destrua o trabalho. Nada sobe para servidor nenhum.
//
// Tudo o que é lido daqui é tratado como dado NÃO confiável: o banco local
// pode estar corrompido, ter sido editado à mão ou vir de uma versão antiga.
//
// VERSÃO 2 — passa a guardar VÁRIAS pranchas (abas). Arquivos versão 1
// continuam legíveis: são convertidos em uma única aba na leitura.

import type { Camada, Prancha } from "@/core/prancha";
import { AJUSTES_NEUTROS } from "@/core/prancha";
import type { PassoReceita, Receita } from "@/core/receita";
import { lerReceita, receitaVazia } from "@/core/receita";
import { limparFontes, guardarFonte } from "@/engine/fontes";
import { definirMascara, limparMascaras, obterMascara } from "@/engine/mascaras";
import {
  guardarOriginal,
  limparOriginais,
  listarOriginais,
} from "@/engine/originais";
import {
  exportarIniciais,
  importarIniciais,
  limparIniciais,
} from "@/engine/estadoInicial";
import type { InicialComCamada } from "@/engine/estadoInicial";

const BANCO = "cambraia";
const LOJA = "sessao";
const CHAVE = "atual";

export const VERSAO_FORMATO = 2;

interface RegistroBlob {
  camadaId: string;
  blob: Blob;
}

/** Tudo o que descreve UMA prancha aberta. */
export interface EntradaAba {
  id: string;
  prancha: Prancha;
  receita: Receita;
  selecionadaId: string | null;
  pilhaRefazer: PassoReceita[];
}

export interface EntradaSessao {
  ativa: EntradaAba | null;
  inativas: EntradaAba[];
}

interface RegistroSessao {
  versao: number;
  salvoEm: string;
  abas: EntradaAba[];
  ativaId: string | null;
  imagens: RegistroBlob[];
  mascaras: RegistroBlob[];
  iniciais: InicialComCamada[];
}

// ---------------------------------------------------------------------------
// Banco
// ---------------------------------------------------------------------------

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open(BANCO, 1);

    pedido.onupgradeneeded = () => {
      const banco = pedido.result;
      if (!banco.objectStoreNames.contains(LOJA)) {
        banco.createObjectStore(LOJA);
      }
    };

    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () =>
      rejeitar(pedido.error ?? new Error("Falha ao abrir o banco local."));
  });
}

function mensagemDeErro(erro: unknown): string {
  if (erro instanceof Error) {
    if (erro.name === "QuotaExceededError") {
      return "O navegador está sem espaço para guardar estas pranchas. Feche uma aba ou use imagens menores.";
    }
    if (erro.name === "SecurityError" || erro.name === "InvalidStateError") {
      return "Este navegador não permitiu o armazenamento local (janela privada ou cookies bloqueados).";
    }
    return erro.message;
  }
  return "Falha desconhecida ao acessar o banco local.";
}

// ---------------------------------------------------------------------------
// Conversão de máscara
// ---------------------------------------------------------------------------

function canvasParaBlob(tela: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolver) => {
    tela.toBlob((blob) => resolver(blob), "image/png");
  });
}

async function canvasDeBlob(
  blob: Blob,
  largura: number,
  altura: number
): Promise<HTMLCanvasElement | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    const tela = document.createElement("canvas");
    tela.width = largura;
    tela.height = altura;

    const ctx = tela.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(bitmap, 0, 0, largura, altura);
    bitmap.close();
    return tela;
  } catch {
    return null;
  }
}

async function coletarMascaras(pranchas: Prancha[]): Promise<RegistroBlob[]> {
  const lista: RegistroBlob[] = [];

  for (const prancha of pranchas) {
    for (const camada of prancha.camadas) {
      const tela = obterMascara(camada.id);
      if (!tela) continue;

      const blob = await canvasParaBlob(tela);
      if (blob) lista.push({ camadaId: camada.id, blob });
    }
  }

  return lista;
}

// ---------------------------------------------------------------------------
// Gravação
// ---------------------------------------------------------------------------

export interface ResultadoGravacao {
  ok: boolean;
  salvoEm?: string;
  motivo?: string;
}

export async function salvarSessao(
  entrada: EntradaSessao
): Promise<ResultadoGravacao> {
  try {
    const abas = [
      ...(entrada.ativa ? [entrada.ativa] : []),
      ...entrada.inativas,
    ];

    const mascaras = await coletarMascaras(abas.map((a) => a.prancha));

    const registro: RegistroSessao = {
      versao: VERSAO_FORMATO,
      // Data gerada dentro de uma ação (gravação), nunca na renderização.
      salvoEm: new Date().toISOString(),
      abas,
      ativaId: entrada.ativa?.id ?? null,
      // imagens e iniciais são globais e indexados por id de camada —
      // como os ids são únicos, servem para todas as pranchas de uma vez.
      imagens: listarOriginais(),
      mascaras,
      iniciais: exportarIniciais(),
    };

    const banco = await abrirBanco();

    await new Promise<void>((resolver, rejeitar) => {
      const tx = banco.transaction(LOJA, "readwrite");
      tx.objectStore(LOJA).put(registro, CHAVE);
      tx.oncomplete = () => resolver();
      tx.onerror = () => rejeitar(tx.error);
      tx.onabort = () => rejeitar(tx.error);
    });

    banco.close();
    return { ok: true, salvoEm: registro.salvoEm };
  } catch (erro) {
    return { ok: false, motivo: mensagemDeErro(erro) };
  }
}

export async function apagarSessao(): Promise<{
  ok: boolean;
  motivo?: string;
}> {
  try {
    const banco = await abrirBanco();

    await new Promise<void>((resolver, rejeitar) => {
      const tx = banco.transaction(LOJA, "readwrite");
      tx.objectStore(LOJA).delete(CHAVE);
      tx.oncomplete = () => resolver();
      tx.onerror = () => rejeitar(tx.error);
    });

    banco.close();
    return { ok: true };
  } catch (erro) {
    return { ok: false, motivo: mensagemDeErro(erro) };
  }
}

// ---------------------------------------------------------------------------
// Leitura e restauração
// ---------------------------------------------------------------------------

function numero(v: unknown, padrao: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : padrao;
}

/**
 * Reconstrói uma prancha, preenchendo com valores seguros tudo o que estiver
 * faltando. Campo ausente não impede a restauração; apenas dado impossível
 * (largura zero, camada sem id) impede.
 */
function validarPrancha(bruto: unknown): Prancha | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const p = bruto as Record<string, unknown>;

  const largura = numero(p.largura, 0);
  const altura = numero(p.altura, 0);
  if (largura <= 0 || altura <= 0) return null;
  if (!Array.isArray(p.camadas) || p.camadas.length === 0) return null;

  const camadas: Camada[] = [];

  for (const item of p.camadas) {
    if (typeof item !== "object" || item === null) return null;
    const c = item as Record<string, unknown>;
    if (typeof c.id !== "string" || c.id.length === 0) return null;

    const a = (
      typeof c.ajustes === "object" && c.ajustes !== null ? c.ajustes : {}
    ) as Record<string, unknown>;

    camadas.push({
      id: c.id,
      nome: typeof c.nome === "string" ? c.nome : "Camada",
      visivel: typeof c.visivel === "boolean" ? c.visivel : true,
      opacidade: Math.min(1, Math.max(0, numero(c.opacidade, 1))),
      ajustes: {
        exposicao: numero(a.exposicao, AJUSTES_NEUTROS.exposicao),
        contraste: numero(a.contraste, AJUSTES_NEUTROS.contraste),
        saturacao: numero(a.saturacao, AJUSTES_NEUTROS.saturacao),
        nitidez: Math.max(0, numero(a.nitidez, AJUSTES_NEUTROS.nitidez)),
      },
      x: numero(c.x, 0),
      y: numero(c.y, 0),
      // Escala zero apagaria a camada: o mínimo é 0,001.
      escalaX: Math.max(0.001, numero(c.escalaX, 1)),
      escalaY: Math.max(0.001, numero(c.escalaY, 1)),
      angulo: numero(c.angulo, 0),
    });
  }

  return {
    id:
      typeof p.id === "string" && p.id.length > 0 ? p.id : crypto.randomUUID(),
    nome: typeof p.nome === "string" ? p.nome : "Prancha restaurada",
    largura: Math.round(largura),
    altura: Math.round(altura),
    camadas,
  };
}

function validarAba(
  bruto: unknown,
  indice: number
): EntradaAba | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const a = bruto as Record<string, unknown>;

  const prancha = validarPrancha(a.prancha);
  if (!prancha) return null;

  const leitura = lerReceita(JSON.stringify(a.receita ?? {}));
  const receita = leitura.ok
    ? leitura.receita
    : receitaVazia(`Prancha ${indice + 1}`, "", {
        largura: prancha.largura,
        altura: prancha.altura,
      });

  const pilha = Array.isArray(a.pilhaRefazer)
    ? (a.pilhaRefazer as PassoReceita[])
    : [];

  return {
    id: typeof a.id === "string" && a.id.length > 0 ? a.id : prancha.id,
    prancha,
    receita,
    selecionadaId:
      typeof a.selecionadaId === "string" ? a.selecionadaId : null,
    pilhaRefazer: pilha,
  };
}

export interface SessaoRestaurada {
  abas: EntradaAba[];
  ativaId: string | null;
  salvoEm: string;
  camadasComFonte: number;
  camadasSemFonte: number;
  mascarasRestauradas: number;
  mascarasGravadas: number;
}

export type ResultadoRestauracao =
  | { ok: true; sessao: SessaoRestaurada }
  | { ok: false; motivo: string };

export async function restaurarSessao(): Promise<ResultadoRestauracao> {
  try {
    const banco = await abrirBanco();

    const registro = await new Promise<Record<string, unknown> | undefined>(
      (resolver, rejeitar) => {
        const tx = banco.transaction(LOJA, "readonly");
        const pedido = tx.objectStore(LOJA).get(CHAVE);
        pedido.onsuccess = () =>
          resolver(pedido.result as Record<string, unknown> | undefined);
        pedido.onerror = () => rejeitar(pedido.error);
      }
    );

    banco.close();

    if (!registro) return { ok: false, motivo: "nada-salvo" };

    const versao = numero(registro.versao, 0);

    let abasBrutas: unknown[] = [];
    let ativaId: string | null = null;

    if (versao === 1) {
      // Formato antigo: uma prancha só, sem pilha de refazer.
      // Convertemos em uma aba para não perder o trabalho já salvo.
      const pranchaAntiga = registro.prancha as
        | Record<string, unknown>
        | undefined;

      abasBrutas = [
        {
          id: pranchaAntiga?.id,
          prancha: registro.prancha,
          receita: registro.receita,
          selecionadaId: registro.selecionadaId,
          pilhaRefazer: [],
        },
      ];
      ativaId =
        typeof pranchaAntiga?.id === "string" ? pranchaAntiga.id : null;
    } else if (versao === VERSAO_FORMATO) {
      abasBrutas = Array.isArray(registro.abas) ? registro.abas : [];
      ativaId =
        typeof registro.ativaId === "string" ? registro.ativaId : null;
    } else {
      return {
        ok: false,
        motivo: `sessão no formato ${String(
          versao
        )}, e este app lê os formatos 1 e ${VERSAO_FORMATO}`,
      };
    }

    const abas: EntradaAba[] = [];
    abasBrutas.forEach((item, indice) => {
      const aba = validarAba(item, indice);
      if (aba) abas.push(aba);
    });

    if (abas.length === 0) {
      return { ok: false, motivo: "os dados das pranchas estão corrompidos" };
    }

    // Recomeça do zero antes de repovoar: restaurar em cima de estado vivo
    // misturaria pranchas diferentes.
    limparFontes();
    limparMascaras();
    limparIniciais();
    limparOriginais();

    let comFonte = 0;
    let semFonte = 0;
    let mascarasRestauradas = 0;

    const imagens = Array.isArray(registro.imagens)
      ? (registro.imagens as RegistroBlob[])
      : [];
    const mascaras = Array.isArray(registro.mascaras)
      ? (registro.mascaras as RegistroBlob[])
      : [];

    for (const aba of abas) {
      for (const camada of aba.prancha.camadas) {
        const imagem = imagens.find((i) => i.camadaId === camada.id);

        if (!imagem || !(imagem.blob instanceof Blob)) {
          semFonte += 1;
          continue;
        }

        const bitmap = await createImageBitmap(imagem.blob);
        guardarFonte(camada.id, bitmap);
        guardarOriginal(camada.id, imagem.blob);
        comFonte += 1;

        const mascara = mascaras.find((m) => m.camadaId === camada.id);
        if (mascara && mascara.blob instanceof Blob) {
          const tela = await canvasDeBlob(
            mascara.blob,
            bitmap.width,
            bitmap.height
          );
          if (tela) {
            definirMascara(camada.id, tela);
            mascarasRestauradas += 1;
          }
        }
      }
    }

    if (Array.isArray(registro.iniciais)) {
      importarIniciais(registro.iniciais);
    }

    const ativa = abas.find((a) => a.id === ativaId) ?? abas[0];

    return {
      ok: true,
      sessao: {
        abas,
        ativaId: ativa.id,
        salvoEm:
          typeof registro.salvoEm === "string" ? registro.salvoEm : "",
        camadasComFonte: comFonte,
        camadasSemFonte: semFonte,
        mascarasRestauradas,
        mascarasGravadas: mascaras.length,
      },
    };
  } catch (erro) {
    return { ok: false, motivo: mensagemDeErro(erro) };
  }
}