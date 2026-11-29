// src/engine/arrastar.ts
// Lê o que foi solto sobre a janela e devolve UM arquivo pronto para entrar
// no mesmo fluxo de "Abrir imagem".
//
// Só a primeira imagem é usada. Não é preguiça: processar várias exigiria
// encadear aberturas assíncronas enquanto o estado da prancha muda, e o
// segundo arquivo leria um estado desatualizado — descartando a imagem sem
// avisar. Uma por gesto é previsível.

const TIPOS_ACEITOS = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/bmp",
];

// Mesmo teto da colagem: acima disso o navegador trava ao decodificar e o
// usuário conclui que o app quebrou, em vez de que a imagem era grande.
export const LIMITE_ARRASTE_BYTES = 64 * 1024 * 1024;

export function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type ResultadoArraste =
  | { estado: "ok"; arquivo: File; ignorados: number }
  | { estado: "sem-arquivo" }
  | { estado: "recusado"; motivo: string };

export function extrairImagemArrastada(
  dados: DataTransfer | null
): ResultadoArraste {
  if (!dados) return { estado: "sem-arquivo" };

  const todos = Array.from(dados.files ?? []);
  if (todos.length === 0) return { estado: "sem-arquivo" };

  const imagens = todos.filter((f) => TIPOS_ACEITOS.includes(f.type));

  if (imagens.length === 0) {
    return {
      estado: "recusado",
      motivo:
        todos.length === 1
          ? "O arquivo solto não é uma imagem aceita. Use PNG, JPG, WEBP, AVIF, GIF ou BMP."
          : `Nenhum dos ${todos.length} arquivos soltos é uma imagem aceita.`,
    };
  }

  const bruto = imagens[0];

  if (bruto.size > LIMITE_ARRASTE_BYTES) {
    return {
      estado: "recusado",
      motivo: `A imagem tem ${tamanhoLegivel(
        bruto.size
      )}. O limite para arrastar é ${tamanhoLegivel(LIMITE_ARRASTE_BYTES)}.`,
    };
  }

  // Arquivo arrastado de dentro de um zip ou de um app às vezes chega sem
  // nome utilizável; o validador de abertura recusaria.
  const nome =
    bruto.name && bruto.name.trim().length > 0 ? bruto.name : nomePadrao(bruto.type);

  return {
    estado: "ok",
    arquivo: new File([bruto], nome, { type: bruto.type }),
    ignorados: imagens.length - 1,
  };
}

function nomePadrao(tipo: string): string {
  const extensao = tipo === "image/jpeg" ? "jpg" : tipo.replace("image/", "");

  // Data gerada dentro do evento de soltar, nunca na renderização.
  const agora = new Date();
  const carimbo = [
    agora.getFullYear(),
    String(agora.getMonth() + 1).padStart(2, "0"),
    String(agora.getDate()).padStart(2, "0"),
  ].join("");
  const hora = [
    String(agora.getHours()).padStart(2, "0"),
    String(agora.getMinutes()).padStart(2, "0"),
    String(agora.getSeconds()).padStart(2, "0"),
  ].join("");

  return `arrastado-${carimbo}-${hora}.${extensao}`;
}