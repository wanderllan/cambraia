// src/cloud/projetos.ts
// Persistência de projetos no Firestore. Guarda DESCRIÇÃO e RECEITA.
// Os pixels nunca sobem: a imagem continua no computador do usuário.

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { auth, banco } from "@/cloud/firebase";
import { lerReceita } from "@/core/receita";
import type { Receita } from "@/core/receita";

export interface ProjetoResumo {
  id: string;
  nome: string;
  largura: number;
  altura: number;
  passos: number;
  atualizadoEm: string;
}

export const COLECAO = "projetos";

function usuarioAtual(): string | null {
  return auth?.currentUser?.uid ?? null;
}

function contarPassos(receita: unknown): number {
  if (typeof receita !== "object" || receita === null) return 0;
  const passos = (receita as { passos?: unknown }).passos;
  return Array.isArray(passos) ? passos.length : 0;
}

export type ResultadoSalvar =
  | { ok: true; id: string }
  | { ok: false; motivo: string };

export async function salvarProjeto(entrada: {
  id?: string;
  nome: string;
  largura: number;
  altura: number;
  receita: Receita;
}): Promise<ResultadoSalvar> {
  if (!banco) {
    return { ok: false, motivo: "A nuvem não está configurada neste ambiente." };
  }

  const dono = usuarioAtual();
  if (!dono) {
    return { ok: false, motivo: "Entre na sua conta para salvar projetos." };
  }

  // Revalida com o MESMO validador usado na importação de arquivo.
  // Assim, nenhuma receita corrompida entra no banco pelo app.
  const conferida = lerReceita(JSON.stringify(entrada.receita));
  if (!conferida.ok) {
    return { ok: false, motivo: `Receita inválida: ${conferida.motivo}` };
  }

  const agora = new Date().toISOString();

  const registro: Record<string, unknown> = {
    dono,
    nome: entrada.nome.slice(0, 120),
    largura: entrada.largura,
    altura: entrada.altura,
    receita: conferida.receita,
    atualizadoEm: agora,
  };

  try {
    if (entrada.id) {
      // Atualização: mantém a data de criação que já está no documento.
      const referencia = doc(banco, COLECAO, entrada.id);
      await setDoc(referencia, registro, { merge: true });
      return { ok: true, id: entrada.id };
    }

    // Criação: gera um id novo e grava. criadoEm só existe uma vez.
    const referencia = doc(collection(banco, COLECAO));
    await setDoc(referencia, { ...registro, criadoEm: agora });
    return { ok: true, id: referencia.id };
  } catch (erro) {
    const codigo = (erro as { code?: string }).code;
    if (codigo === "permission-denied") {
      return {
        ok: false,
        motivo:
          "As regras do banco recusaram o salvamento. Confirme que você está logado e que as regras do Firestore foram publicadas.",
      };
    }
    return { ok: false, motivo: (erro as Error).message };
  }
}

export type ResultadoLista =
  | { ok: true; projetos: ProjetoResumo[] }
  | { ok: false; motivo: string };

export async function listarProjetos(): Promise<ResultadoLista> {
  if (!banco) return { ok: false, motivo: "Nuvem não configurada." };

  const dono = usuarioAtual();
  if (!dono) return { ok: false, motivo: "Entre na sua conta." };

  try {
    // O filtro por dono é OBRIGATÓRIO no Firestore: as regras autorizam a
    // consulta, não a filtram. Consultar sem ele resulta em permission-denied.
    // Não usamos orderBy aqui de propósito: where + orderBy exigiria um índice
    // composto, e o Firestore devolveria um erro pedindo para criá-lo.
    const consulta = query(
      collection(banco, COLECAO),
      where("dono", "==", dono)
    );

    const resultado = await getDocs(consulta);

    const projetos = resultado.docs
      .map((item) => {
        const dados = item.data();
        return {
          id: item.id,
          nome: String(dados.nome ?? "Sem nome"),
          largura: Number(dados.largura ?? 0),
          altura: Number(dados.altura ?? 0),
          passos: contarPassos(dados.receita),
          atualizadoEm: String(dados.atualizadoEm ?? ""),
        };
      })
      // Ordenação no navegador: 50 projetos é uma lista pequena e isso
      // dispensa a criação de índice no console do Firebase.
      .sort((a, b) => (a.atualizadoEm < b.atualizadoEm ? 1 : -1))
      .slice(0, 50);

    return { ok: true, projetos };
  } catch (erro) {
    const codigo = (erro as { code?: string }).code;
    if (codigo === "permission-denied") {
      return {
        ok: false,
        motivo:
          "As regras do banco recusaram a leitura. Publique as regras do Firestore e confirme que você está logado.",
      };
    }
    return { ok: false, motivo: (erro as Error).message };
  }
}

export type ResultadoAbrir =
  | { ok: true; nome: string; largura: number; altura: number; receita: Receita }
  | { ok: false; motivo: string };

export async function abrirProjeto(id: string): Promise<ResultadoAbrir> {
  if (!banco) return { ok: false, motivo: "Nuvem não configurada." };

  try {
    const referencia = doc(banco, COLECAO, id);
    const instantaneo = await getDoc(referencia);

    if (!instantaneo.exists()) {
      return { ok: false, motivo: "Projeto não encontrado ou apagado." };
    }

    const dados = instantaneo.data();

    // A receita vem do banco como dado NÃO confiável: passa pelo validador.
    const leitura = lerReceita(JSON.stringify(dados.receita));
    if (!leitura.ok) {
      return { ok: false, motivo: `Projeto corrompido: ${leitura.motivo}` };
    }

    return {
      ok: true,
      nome: String(dados.nome ?? "Projeto"),
      largura: Number(dados.largura ?? 0),
      altura: Number(dados.altura ?? 0),
      receita: leitura.receita,
    };
  } catch (erro) {
    return { ok: false, motivo: (erro as Error).message };
  }
}

export async function apagarProjeto(
  id: string
): Promise<{ ok: boolean; motivo?: string }> {
  if (!banco) return { ok: false, motivo: "Nuvem não configurada." };

  try {
    await deleteDoc(doc(banco, COLECAO, id));
    return { ok: true };
  } catch (erro) {
    return { ok: false, motivo: (erro as Error).message };
  }
}