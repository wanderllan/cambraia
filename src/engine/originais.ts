// src/engine/originais.ts
// Guarda o ARQUIVO ORIGINAL de cada camada (File/Blob), não o ImageBitmap.
// É o que permite reconstruir a prancha depois de recarregar a página:
// bitmap não é serializável, mas o arquivo que o originou é.

const originais = new Map<string, Blob>();

export function guardarOriginal(camadaId: string, blob: Blob): void {
  originais.set(camadaId, blob);
}

export function obterOriginal(camadaId: string): Blob | null {
  return originais.get(camadaId) ?? null;
}

export function removerOriginal(camadaId: string): void {
  originais.delete(camadaId);
}

export function limparOriginais(): void {
  originais.clear();
}

export function listarOriginais(): { camadaId: string; blob: Blob }[] {
  return Array.from(originais, ([camadaId, blob]) => ({ camadaId, blob }));
}