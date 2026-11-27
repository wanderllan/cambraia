// src/cloud/firebase.ts
// Cliente único do Firebase. A apiKey é PÚBLICA por projeto: ela identifica
// o APP, não o usuário. Quem protege os dados são as regras do Firestore.
// No Firebase não existe chave secreta que vá para o navegador.

import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

export const nuvemConfigurada = Object.values(config).every((v) => v.length > 0);

// getApps().length evita o erro "Firebase App named '[DEFAULT]' already exists",
// que acontece toda vez que o servidor de desenvolvimento recarrega o código.
const app = nuvemConfigurada
  ? getApps().length > 0
    ? getApp()
    : initializeApp(config)
  : null;

export const auth = app ? getAuth(app) : null;
export const banco = app ? getFirestore(app) : null;