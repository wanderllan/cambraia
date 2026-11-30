// src/cloud/excluirConta.ts
// Exclusão de conta pelo próprio usuário.
//
// A ordem das etapas é a parte importante deste arquivo:
//   1. reautenticar   → falha rápido, sem apagar nada
//   2. apagar projetos → só com identidade confirmada
//   3. apagar o usuário → por último; sem credencial seria impossível
//      apagar os documentos depois, e eles ficariam órfãos no banco
//
// Se a etapa 3 falhar depois da 2, o usuário perde os projetos mas mantém a
// conta. É ruim, porém reversível: ele continua podendo entrar e salvar de
// novo. O contrário não teria volta.

import {
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { auth, banco } from "@/cloud/firebase";
import { COLECAO } from "@/cloud/projetos";

export type ResultadoExclusao =
  | { ok: true; projetosApagados: number }
  | { ok: false; motivo: string };

/** Traduz os códigos de erro que o usuário realmente pode encontrar. */
function traduzir(codigo: string): string {
  const mapa: Record<string, string> = {
    "auth/invalid-credential": "Senha incorreta.",
    "auth/wrong-password": "Senha incorreta.",
    "auth/too-many-requests":
      "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.",
    "auth/network-request-failed":
      "Sem conexão com a nuvem. Verifique sua internet.",
    "auth/requires-recent-login":
      "Por segurança, o Firebase exige um login recente. Saia e entre de novo, depois repita a exclusão.",
    "permission-denied":
      "As regras do banco recusaram a operação. Confirme que as regras do Firestore permitem excluir documentos do próprio usuário.",
    unavailable:
      "O serviço está fora do ar neste momento. Tente novamente em alguns minutos.",
  };
  return mapa[codigo] ?? `Falha ao excluir a conta (${codigo}).`;
}

export async function excluirContaUsuario(
  senha: string
): Promise<ResultadoExclusao> {
  if (!auth || !banco) {
    return {
      ok: false,
      motivo: "A nuvem não está configurada neste ambiente.",
    };
  }

  const usuario = auth.currentUser;
  if (!usuario) {
    return { ok: false, motivo: "Entre na sua conta para excluí-la." };
  }

  const email = usuario.email;
  if (!email) {
    return {
      ok: false,
      motivo:
        "Esta conta não tem e-mail associado, então não é possível confirmar a senha. Fale com o suporte.",
    };
  }

  // As duas constantes abaixo existem por um motivo técnico concreto:
  // `auth` e `banco` vêm de outro módulo e o TypeScript NÃO mantém a
  // verificação de nulo acima quando o valor é usado dentro de blocos `try`,
  // de laços ou de callbacks. Copiar para constantes locais resolve de vez,
  // sem espalhar `!` (que só esconde o problema).
  const autenticacao = auth;
  const db = banco;

  // --- 1. Confirmar identidade ---
  try {
    const credencial = EmailAuthProvider.credential(email, senha);
    await reauthenticateWithCredential(usuario, credencial);
  } catch (erro) {
    const codigo = (erro as { code?: string }).code ?? "";
    return { ok: false, motivo: traduzir(codigo) };
  }

  // --- 2. Apagar os projetos do usuário ---
  let apagados = 0;

  try {
    const consulta = query(
      collection(db, COLECAO),
      where("dono", "==", usuario.uid)
    );
    const resultado = await getDocs(consulta);

    // Em paralelo: apagar um a um fica lento quando há dezenas de projetos e,
    // como esta é a última operação do usuário, não há por que economizar.
    await Promise.all(
      resultado.docs.map((item) => deleteDoc(doc(db, COLECAO, item.id)))
    );

    apagados = resultado.docs.length;
  } catch (erro) {
    const codigo = (erro as { code?: string }).code ?? "";
    return {
      ok: false,
      motivo:
        codigo === "permission-denied"
          ? "O banco recusou apagar os projetos. Confirme que as regras do Firestore permitem delete ao dono do documento."
          : traduzir(codigo),
    };
  }

  // --- 3. Apagar a credencial ---
  try {
    await deleteUser(usuario);
  } catch (erro) {
    const codigo = (erro as { code?: string }).code ?? "";
    return {
      ok: false,
      motivo: `${traduzir(codigo)} Os ${apagados} ${
        apagados === 1 ? "projeto foi apagado" : "projetos foram apagados"
      }, mas a conta continua ativa.`,
    };
  }

  // `autenticacao` não é usada depois da etapa 1, mas mantê-la declarada
  // documenta que a sessão já foi reconfirmada aqui.
  void autenticacao;

  return { ok: true, projetosApagados: apagados };
}