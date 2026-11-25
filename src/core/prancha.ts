// src/core/prancha.ts
// Domínio puro: este arquivo NUNCA importa React nem toca no navegador.
// É isso que permite o mesmo código rodar no navegador, no desktop e no servidor.

export interface Camada {
  id: string;
  nome: string;
  visivel: boolean;
  opacidade: number; // 0 = invisível, 1 = totalmente opaca
}

export interface Prancha {
  id: string;
  nome: string;
  largura: number; // em pixels reais da imagem
  altura: number;
  camadas: Camada[];
}

/**
 * Cria a Prancha inicial a partir de uma imagem recém-aberta.
 * A imagem entra como uma única camada chamada "Original".
 */
export function criarPranchaDeImagem(
  nomeArquivo: string,
  largura: number,
  altura: number
): Prancha {
  return {
    id: crypto.randomUUID(),
    nome: nomeArquivo,
    largura,
    altura,
    camadas: [
      {
        id: crypto.randomUUID(),
        nome: "Original",
        visivel: true,
        opacidade: 1,
      },
    ],
  };
}