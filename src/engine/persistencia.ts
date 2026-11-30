// src/engine/persistencia.ts
// Guarda as pranchas abertas no navegador (IndexedDB), para que recarregar a
// página não destrua o trabalho. Nada sobe para servidor nenhum.
//
// Tudo o que é lido daqui é tratado como dado NÃO confiável: o banco local
// pode estar corrompido, editado à mão ou vir de uma versão antiga.
//
// VERSÃO 3 — gravação INCREMENTAL.
// Antes, a cada 1,2 s o app regravava todas as imagens de todas as abas dentro
// de um único registro. Agora cada blob tem a sua própria chave:
//
//   atual              → metadados (abas, receita, dimensões) — poucos KB
//   origem:<idCamada>  → arquivo original da camada  — imutável após criado
//   mascara:<idCamada> → PNG da máscara              — só a aba ativa muda
//
// Formatos 1 e 2 continuam legíveis: são convertidos ao restaurar e migrados
// na primeira gravação seguinte.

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
const CHAVE_META = "atual";

const PREFIXO_ORIGEM = "origem:";
const PREFIXO_MASCARA = "mascara:";

export const VERSAO_FORMATO = 3;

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

/**
 * Registro de metadados. Na versão 3 NÃO contém imagens: elas moram em chaves
 * próprias. `imagens` e `mascaras` existem apenas para ler os formatos 1 e 2.
 */
interface RegistroSessao {
  versao: number;
  salvoEm: string;
  abas: EntradaAba[];
  ativaId: string | null;
  iniciais: InicialComCamada[];
  imagens?: RegistroBlob[];
  mascaras?: RegistroBlob[];
  prancha?: unknown;
  receita?: unknown;
  selecionadaId?: unknown;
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

/** Lê uma chave. Devolve undefined quando ela não existe. */
function lerChave<T>(banco: IDBDatabase, chave: string): Promise<T | undefined> {
  return new Promise((resolver, rejeitar) => {
    const tx = banco.transaction(LOJA, "readonly");
    const pedido = tx.objectStore(LOJA).get(chave);
    pedido.onsuccess = () => resolver(pedido.result as T | undefined);
    pedido.onerror = () => rejeitar(pedido.error);
  });
}

function listarChaves(banco: IDBDatabase): Promise<string[]> {
  return new Promise((resolver, rejeitar) => {
    const tx = banco.transaction(LOJA, "readonly");
    const pedido = tx.objectStore(LOJA).getAllKeys();
    pedido.onsuccess = () =>
      resolver((pedido.result as IDBValidKey[]).map((k) => String(k)));
    pedido.onerror = () => rejeitar(pedido.error);
  });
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

// ---------------------------------------------------------------------------
// Gravação
// ---------------------------------------------------------------------------

export interface ResultadoGravacao {
  ok: boolean;
  salvoEm?: string;
  motivo?: string;
}

interface Operacao {
  chave: string;
  valor?: Blob;
  remover?: boolean;
}

export async function salvarSessao(
  entrada: EntradaSessao
): Promise<ResultadoGravacao> {
  let banco: IDBDatabase | null = null;

  try {
    const abas = [
      ...(entrada.ativa ? [entrada.ativa] : []),
      ...entrada.inativas,
    ];

    banco = await abrirBanco();

    const existentes = new Set(await listarChaves(banco));

    const operacoes: Operacao[] = [];
    const idsValidos = new Set<string>();

    const ativaId = entrada.ativa?.prancha.id ?? null;

    // --- Original de cada camada ---
    // O arquivo original é imutável: criado junto com a camada e nunca
    // reescrito. Se a chave já existe, o conteúdo é necessariamente o mesmo.
    // É esta linha que elimina o reenvio de dezenas de MB por salvamento.
    for (const item of listarOriginais()) {
      if (!item || typeof item.camadaId !== "string") continue;
      if (!(item.blob instanceof Blob)) continue;

      const chave = PREFIXO_ORIGEM + item.camadaId;
      if (!existentes.has(chave)) {
        operacoes.push({ chave, valor: item.blob });
      }
    }

    // --- Máscara de cada camada ---
    let mascarasEncontradas = 0;

    for (const aba of abas) {
      const ehAtiva = aba.prancha.id === ativaId;

      for (const camada of aba.prancha.camadas) {
        idsValidos.add(camada.id);

        const chave = PREFIXO_MASCARA + camada.id;

        // Aba que não está em edição não pode ter máscara alterada — pintar
        // exige que ela esteja no palco. Se a chave já existe, não vale o
        // custo de reencodar o PNG dela a cada salvamento.
        if (!ehAtiva && existentes.has(chave)) {
          mascarasEncontradas += 1;
          continue;
        }

        const tela = obterMascara(camada.id);
        if (!tela) continue;

        const blob = await canvasParaBlob(tela);
        if (!blob) continue;

        operacoes.push({ chave, valor: blob });
        mascarasEncontradas += 1;
      }
    }

    // --- Limpeza de sobras ---
    // Blob de camada que não existe mais (aba fechada, camada removida) fica
    // ocupando espaço para sempre se ninguém apagar.
    for (const chave of existentes) {
      const ehOrigem = chave.startsWith(PREFIXO_ORIGEM);
      const ehMascara = chave.startsWith(PREFIXO_MASCARA);
      if (!ehOrigem && !ehMascara) continue;

      const id = chave.slice(
        (ehOrigem ? PREFIXO_ORIGEM : PREFIXO_MASCARA).length
      );
      if (!idsValidos.has(id)) operacoes.push({ chave, remover: true });
    }

    const meta: RegistroSessao = {
      versao: VERSAO_FORMATO,
      // Data gerada dentro de uma ação (gravação), nunca na renderização.
      salvoEm: new Date().toISOString(),
      abas,
      ativaId,
      iniciais: exportarIniciais(),
    };

    await new Promise<void>((resolver, rejeitar) => {
      const tx = banco!.transaction(LOJA, "readwrite");
      const loja = tx.objectStore(LOJA);

      for (const op of operacoes) {
        if (op.remover) {
          loja.delete(op.chave);
        } else if (op.valor) {
          loja.put(op.valor, op.chave);
        }
      }

      loja.put(meta, CHAVE_META);

      tx.oncomplete = () => resolver();
      tx.onerror = () => rejeitar(tx.error);
      tx.onabort = () => rejeitar(tx.error);
    });

    banco.close();
    return { ok: true, salvoEm: meta.salvoEm };
  } catch (erro) {
    if (banco) banco.close();
    return { ok: false, motivo: mensagemDeErro(erro) };
  }
}

export async function apagarSessao(): Promise<{
  ok: boolean;
  motivo?: string;
}> {
  let banco: IDBDatabase | null = null;

  try {
    banco = await abrirBanco();

    await new Promise<void>((resolver, rejeitar) => {
      const tx = banco!.transaction(LOJA, "readwrite");
      // clear() e não delete(CHAVE_META): na versão 3 os blobs moram em
      // chaves próprias e continuariam ocupando espaço para sempre.
      tx.objectStore(LOJA).clear();
      tx.oncomplete = () => resolver();
      tx.onerror = () => rejeitar(tx.error);
      tx.onabort = () => rejeitar(tx.error);
    });

    banco.close();
    return { ok: true };
  } catch (erro) {
    if (banco) banco.close();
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

function validarAba(bruto: unknown, indice: number): EntradaAba | null {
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
  let banco: IDBDatabase | null = null;

  try {
    banco = await abrirBanco();

    const meta = await lerChave<RegistroSessao>(banco, CHAVE_META);
    if (!meta) return { ok: false, motivo: "nada-salvo" };

    const versao = numero(meta.versao, 0);

    let abasBrutas: unknown[] = [];
    let ativaId: string | null = null;

    // Blobs do formato antigo vêm embutidos no registro; no formato 3 vêm de
    // chaves próprias. A variável abaixo permite tratar os dois casos com o
    // mesmo laço mais adiante.
    let legadoImagens: RegistroBlob[] = [];
    let legadoMascaras: RegistroBlob[] = [];
    let formatoIncremental = false;

    if (versao === 1) {
      const pranchaAntiga = meta.prancha as Record<string, unknown> | undefined;

      abasBrutas = [
        {
          id: pranchaAntiga?.id,
          prancha: meta.prancha,
          receita: meta.receita,
          selecionadaId: meta.selecionadaId,
          pilhaRefazer: [],
        },
      ];
      ativaId =
        typeof pranchaAntiga?.id === "string" ? pranchaAntiga.id : null;
      legadoImagens = Array.isArray(meta.imagens) ? meta.imagens : [];
      legadoMascaras = Array.isArray(meta.mascaras) ? meta.mascaras : [];
    } else if (versao === 2) {
      abasBrutas = Array.isArray(meta.abas) ? meta.abas : [];
      ativaId = typeof meta.ativaId === "string" ? meta.ativaId : null;
      legadoImagens = Array.isArray(meta.imagens) ? meta.imagens : [];
      legadoMascaras = Array.isArray(meta.mascaras) ? meta.mascaras : [];
    } else if (versao === VERSAO_FORMATO) {
      abasBrutas = Array.isArray(meta.abas) ? meta.abas : [];
      ativaId = typeof meta.ativaId === "string" ? meta.ativaId : null;
      formatoIncremental = true;
    } else {
      return {
        ok: false,
        motivo: `sessão no formato ${String(
          versao
        )}, e este app lê os formatos 1, 2 e ${VERSAO_FORMATO}`,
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
    let mascarasGravadas = 0;

    for (const aba of abas) {
      for (const camada of aba.prancha.camadas) {
        let blobImagem: Blob | null = null;

        if (formatoIncremental) {
          const bruto = await lerChave<Blob>(
            banco,
            PREFIXO_ORIGEM + camada.id
          );
          if (bruto instanceof Blob) blobImagem = bruto;
        } else {
          const achado = legadoImagens.find((i) => i.camadaId === camada.id);
          if (achado && achado.blob instanceof Blob) blobImagem = achado.blob;
        }

        if (!blobImagem) {
          semFonte += 1;
          continue;
        }

        const bitmap = await createImageBitmap(blobImagem);
        guardarFonte(camada.id, bitmap);
        guardarOriginal(camada.id, blobImagem);
        comFonte += 1;

        let blobMascara: Blob | null = null;

        if (formatoIncremental) {
          const bruto = await lerChave<Blob>(
            banco,
            PREFIXO_MASCARA + camada.id
          );
          if (bruto instanceof Blob) blobMascara = bruto;
        } else {
          const achado = legadoMascaras.find((m) => m.camadaId === camada.id);
          if (achado && achado.blob instanceof Blob) blobMascara = achado.blob;
        }

        if (!blobMascara) continue;

        mascarasGravadas += 1;

        const tela = await canvasDeBlob(
          blobMascara,
          bitmap.width,
          bitmap.height
        );
        if (tela) {
          definirMascara(camada.id, tela);
          mascarasRestauradas += 1;
        }
      }
    }

    if (Array.isArray(meta.iniciais)) {
      importarIniciais(meta.iniciais);
    }

    const ativa = abas.find((a) => a.id === ativaId) ?? abas[0];

    return {
      ok: true,
      sessao: {
        abas,
        ativaId: ativa.id,
        salvoEm: typeof meta.salvoEm === "string" ? meta.salvoEm : "",
        camadasComFonte: comFonte,
        camadasSemFonte: semFonte,
        mascarasRestauradas,
        mascarasGravadas,
      },
    };
  } catch (erro) {
    return { ok: false, motivo: mensagemDeErro(erro) };
  } finally {
    if (banco) banco.close();
  }
}