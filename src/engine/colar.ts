// src/engine/colar.ts
// Extrai a imagem de uma colagem (Ctrl + V).
// Não guarda nada: só lê o que veio da área de transferência e devolve um
// File pronto para entrar no mesmo fluxo de "Abrir imagem".
// Manter isso num arquivo separado deixa o page.tsx com uma linha de chamada
// em vez de trinta linhas de leitura de clipboard.

const TIPOS_ACEITOS = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/bmp",
];

// 64 MB. Acima disso o navegador costuma travar ao decodificar, e o usuário
// acha que o app quebrou em vez de achar que a imagem era grande demais.
export const LIMITE_COLAGEM_BYTES = 64 * 1024 * 1024;

export function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Três estados possíveis. "sem-imagem" é o caso NORMAL de colar texto —
// não é erro e não deve virar mensagem vermelha na tela.
export type ResultadoColar =
  | { estado: "ok"; arquivo: File }
  | { estado: "sem-imagem" }
  | { estado: "recusado"; motivo: string };

export function extrairImagemColada(dados: DataTransfer | null): ResultadoColar {
  if (!dados) return { estado: "sem-imagem" };

  const itens = Array.from(dados.items ?? []);

  const candidato = itens.find(
    (item) => item.kind === "file" && TIPOS_ACEITOS.includes(item.type)
  );

  if (!candidato) {
    // Pode ser texto, HTML, PDF, planilha. Nesse caso não é problema do app:
    // devolvemos "sem imagem" para a colagem seguir o comportamento normal
    // do navegador, sem interceptar nada.
    return { estado: "sem-imagem" };
  }

  const bruto = candidato.getAsFile();
  if (!bruto) {
    return {
      estado: "recusado",
      motivo:
        "A área de transferência informou uma imagem, mas não foi possível lê-la. Tente copiar de novo.",
    };
  }

  if (bruto.size > LIMITE_COLAGEM_BYTES) {
    return {
      estado: "recusado",
      motivo: `A imagem colada tem ${tamanhoLegivel(
        bruto.size
      )}. O limite para colar é ${tamanhoLegivel(LIMITE_COLAGEM_BYTES)}.`,
    };
  }

  // Imagem copiada de página web ou de app costuma vir SEM nome.
  // Sem nome nem extensão, o validador de "Abrir imagem" recusaria o arquivo.
  const nome =
    bruto.name && bruto.name.trim().length > 0
      ? bruto.name
      : nomeDeColagem(bruto.type);

  // Reempacotar como File garante nome e tipo consistentes — algumas fontes
  // entregam o blob com tipo vazio, o que quebraria a validação adiante.
  const arquivo = new File([bruto], nome, { type: bruto.type });

  return { estado: "ok", arquivo };
}

function nomeDeColagem(tipo: string): string {
  const extensao = tipo === "image/jpeg" ? "jpg" : tipo.replace("image/", "");

  // Data gerada dentro do evento de colagem, nunca durante a renderização.
  // Gerar data na renderização é o erro que o Next.js acusa como diferença
  // entre servidor e navegador.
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

  return `colado-${carimbo}-${hora}.${extensao}`;
}