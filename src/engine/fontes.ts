// src/engine/fontes.ts
// Guarda os pixels de cada camada FORA do estado do React.
// Motivo: ImageBitmap não é um objeto comum — colocá-lo no estado do React
// provoca redesenhos caros e, pior, dificulta liberar a memória depois.

const fontes = new Map<string, ImageBitmap>();

export function guardarFonte(camadaId: string, bitmap: ImageBitmap): void {
  const anterior = fontes.get(camadaId);
  if (anterior && anterior !== bitmap) anterior.close(); // libera a antiga
  fontes.set(camadaId, bitmap);
}

export function obterFonte(camadaId: string): ImageBitmap | null {
  return fontes.get(camadaId) ?? null;
}

export function removerFonte(camadaId: string): void {
  const bitmap = fontes.get(camadaId);
  if (bitmap) {
    bitmap.close();
    fontes.delete(camadaId);
  }
}

export function limparFontes(): void {
  for (const bitmap of fontes.values()) bitmap.close();
  fontes.clear();
}