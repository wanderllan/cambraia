// src/cloud/usarSessao.ts
"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import type { User } from "firebase/auth";
import { auth } from "@/cloud/firebase";

/**
 * Diz quem está logado.
 * A sessão é lida dentro do useEffect, nunca no valor inicial do estado:
 * no Next.js 16 o primeiro render também acontece no servidor, e ali não
 * existe sessão — foi esse tipo de coisa que quebrou o build antes.
 */
export function useSessao() {
  const [usuario, setUsuario] = useState<User | null>(null);
  const [carregando, setCarregando] = useState(Boolean(auth));

  useEffect(() => {
    if (!auth) return;

    // No Firebase, onAuthStateChanged já dispara uma vez logo ao registrar,
    // com o usuário atual (ou null). Não é preciso pedir a sessão antes.
    const cancelar = onAuthStateChanged(auth, (u) => {
      setUsuario(u);
      setCarregando(false);
    });

    return () => cancelar();
  }, []);

  return { usuario, carregando };
}