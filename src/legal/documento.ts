// src/legal/documento.ts
// Formato mínimo para os documentos legais.
//
// O texto é escrito como TEXTO, não como estrutura de dados. Isso permite
// revisar as cláusulas lendo o próprio arquivo — o que importa, porque estes
// documentos vão passar por revisão jurídica.
//
// Convenções:
//   ## Título          → início de seção
//   linha em branco    → separa parágrafos
//   | a | b |          → linha de tabela (a primeira vira cabeçalho)

export type Bloco =
  | { tipo: "secao"; texto: string }
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "tabela"; colunas: string[]; linhas: string[][] };

export interface DocumentoLegal {
  titulo: string;
  atualizadoEm: string;
  texto: string;
}

export function interpretar(texto: string): Bloco[] {
  const blocos: Bloco[] = [];
  let tabela: { colunas: string[]; linhas: string[][] } | null = null;
  let paragrafo: string[] = [];

  const fecharParagrafo = () => {
    if (paragrafo.length === 0) return;
    blocos.push({ tipo: "paragrafo", texto: paragrafo.join(" ") });
    paragrafo = [];
  };

  const fecharTabela = () => {
    if (!tabela) return;
    if (tabela.colunas.length > 0) blocos.push({ tipo: "tabela", ...tabela });
    tabela = null;
  };

  for (const linhaBruta of texto.split("\n")) {
    const linha = linhaBruta.trim();

    // Linha de tabela: "| Dado | Para que serve |"
    if (linha.startsWith("|")) {
      fecharParagrafo();

      // slice(1, -1) descarta as bordas vazias que o split cria.
      const celulas = linha
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim());

      if (!tabela) {
        tabela = { colunas: celulas, linhas: [] };
      } else {
        tabela.linhas.push(celulas);
      }
      continue;
    }

    fecharTabela();

    if (linha === "") {
      fecharParagrafo();
      continue;
    }

    if (linha.startsWith("## ")) {
      fecharParagrafo();
      blocos.push({ tipo: "secao", texto: linha.slice(3).trim() });
      continue;
    }

    paragrafo.push(linha);
  }

  fecharTabela();
  fecharParagrafo();

  return blocos;
}