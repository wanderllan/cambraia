// src/app/termos/page.tsx
import type { Metadata } from "next";
import PaginaLegal from "@/ui/PaginaLegal";
import { TERMOS } from "@/legal/termos";

export const metadata: Metadata = {
  title: "Termos de Uso — Cambraia",
  description:
    "Condições de uso da plataforma Cambraia de edição de imagens.",
};

export default function Termos() {
  return <PaginaLegal documento={TERMOS} />;
}