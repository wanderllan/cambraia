// src/app/privacidade/page.tsx
import type { Metadata } from "next";
import PaginaLegal from "@/ui/PaginaLegal";
import { PRIVACIDADE } from "@/legal/privacidade";

export const metadata: Metadata = {
  title: "Política de Privacidade — Cambraia",
  description:
    "Como o Cambraia trata dados pessoais, conforme a Lei nº 13.709/2018 (LGPD).",
};

export default function Privacidade() {
  return <PaginaLegal documento={PRIVACIDADE} />;
}