// src/engine/persistencia.ts
// Guarda a prancha no próprio navegador (IndexedDB), para que recarregar a
// página não destrua o trabalho. Nada sobe para servidor nenhum.
//
// Tudo o que é lido daqui é tratado como dado NÃO confiável: o banco local
// pode estar corrompido, ter sido editado à mão ou vir de uma versão antiga.

import type { Camada, Prancha } from "@/core/prancha";
import { AJUSTES_NEUTROS } from "@/core/prancha";
import type { Receita } from "@/core/receita";
import { lerReceita } from "@/core/receita";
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

// Muda quando o formato gravado mudar. Sessão de versão antiga é recusada
// em vez de lida pela metade — evita bug silencioso depois de uma atualização.
export const VERSAO_FORMATO = 1;

interface RegistroBlob {
  camadaId: string;
  blob: Blob;
}

interface RegistroSessao {
  versao: number;
  salvoEm: string;
  prancha: Prancha;
  receita: Receita;
  selecionadaId: string | null;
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
      return "O navegador está sem espaço para guardar esta prancha. Use uma imagem menor ou descarte a sessão salva.";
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

async function coletarMascaras(prancha: Prancha): Promise<RegistroBlob[]> {
  const lista: RegistroBlob[] = [];

  for (const camada of prancha.camadas) {
    const tela = obterMascara(camada.id);
    if (!tela) continue;

    const blob = await canvasParaBlob(tela);
    if (blob) lista.push({ camadaId: camada.id, blob });
  }

  return lista;
}

// ---------------------------------------------------------------------------
// Gravação
// ---------------------------------------------------------------------------

export interface EntradaSessao {
  prancha: Prancha;
  receita: Receita;
  selecionadaId: string | null;
}

export interface ResultadoGravacao {
  ok: boolean;
  salvoEm?: string;
  motivo?: string;
}

export async function salvarSessao(
  entrada: EntradaSessao
): Promise<ResultadoGravacao> {
  try {
    const mascaras = await coletarMascaras(entrada.prancha);

    const registro: RegistroSessao = {
      versao: VERSAO_FORMATO,
      // Data gerada dentro de uma ação (gravação), nunca durante a renderização.
      salvoEm: new Date().toISOString(),
      prancha: entrada.prancha,
      receita: entrada.receita,
      selecionadaId: entrada.selecionadaId,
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
 * Reconstrói a prancha a partir do registro, preenchendo com valores seguros
 * tudo o que estiver faltando. Um campo ausente não deve impedir a
 * restauração — só um dado impossível (como largura zero) impede.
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
    id: typeof p.id === "string" && p.id.length > 0 ? p.id : crypto.randomUUID(),
    nome: typeof p.nome === "string" ? p.nome : "Prancha restaurada",
    largura: Math.round(largura),
    altura: Math.round(altura),
    camadas,
  };
}

export interface SessaoRestaurada {
  prancha: Prancha;
  receita: Receita;
  selecionadaId: string | null;
  salvoEm: string;
  camadasComFonte: number;
  camadasSemFonte: number;
  // Quantas máscaras voltaram e quantas existiam gravadas.
  // A diferença é falha de leitura e precisa ser anunciada, não escondida.
  mascarasRestauradas: number;
  mascarasGravadas: number;
}

export type ResultadoRestauracao =
  | { ok: true; sessao: SessaoRestaurada }
  | { ok: false; motivo: string };

export async function restaurarSessao(): Promise<ResultadoRestauracao> {
  try {
    const banco = await abrirBanco();

    const registro = await new Promise<RegistroSessao | undefined>(
      (resolver, rejeitar) => {
        const tx = banco.transaction(LOJA, "readonly");
        const pedido = tx.objectStore(LOJA).get(CHAVE);
        pedido.onsuccess = () =>
          resolver(pedido.result as RegistroSessao | undefined);
        pedido.onerror = () => rejeitar(pedido.error);
      }
    );

    banco.close();

    if (!registro) return { ok: false, motivo: "nada-salvo" };

    if (registro.versao !== VERSAO_FORMATO) {
      return {
        ok: false,
        motivo: `sessão no formato ${String(
          registro.versao
        )}, e este app lê o formato ${VERSAO_FORMATO}`,
      };
    }

    const prancha = validarPrancha(registro.prancha);
    if (!prancha) {
      return { ok: false, motivo: "os dados da prancha estão corrompidos" };
    }

    const leitura = lerReceita(JSON.stringify(registro.receita));
    if (!leitura.ok) {
      return { ok: false, motivo: `a receita salva é inválida (${leitura.motivo})` };
    }

    // Recomeça do zero antes de repovoar: restaurar em cima de estado vivo
    // misturaria duas pranchas diferentes.
    limparFontes();
    limparMascaras();
    limparIniciais();
    limparOriginais();

        let comFonte = 0;
    let semFonte = 0;
    let mascarasRestauradas = 0;

    const imagens = Array.isArray(registro.imagens) ? registro.imagens : [];
    const mascaras = Array.isArray(registro.mascaras) ? registro.mascaras : [];

    for (const camada of prancha.camadas) {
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

    if (Array.isArray(registro.iniciais)) {
      importarIniciais(registro.iniciais);
    }

    return {
      ok: true,
      sessao: {
        prancha,
        receita: leitura.receita,
        selecionadaId:
          registro.selecionadaId ?? prancha.camadas[0]?.id ?? null,
        salvoEm: registro.salvoEm,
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