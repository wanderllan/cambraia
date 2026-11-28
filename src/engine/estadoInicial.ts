// src/engine/estadoInicial.ts
// Guarda a transformação de criação de cada camada.
// É o "estado zero" que o desfazer precisa para devolver a camada ao lugar
// quando nenhum passo de transformação resta na receita.
// Sem este registro, desfazer tudo jogaria a camada para o canto superior
// esquerdo em tamanho natural — apagando o encaixe automático.

export interface TransformacaoInicial {
  x: number;
  y: number;
  escalaX: number;
  escalaY: number;
  angulo: number;
}

const iniciais = new Map<string, TransformacaoInicial>();

export function registrarInicial(
  camadaId: string,
  t: TransformacaoInicial
): void {
  iniciais.set(camadaId, { ...t });
}

export function obterInicial(camadaId: string): TransformacaoInicial | null {
  return iniciais.get(camadaId) ?? null;
}

export function removerInicial(camadaId: string): void {
  iniciais.delete(camadaId);
}

export function limparIniciais(): void {
  iniciais.clear();
}