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

/**
 * O tipo usado na gravação em disco: a transformação inicial MAIS o id da
 * camada a que pertence. O registro em memória usa o id como chave do Map;
 * para gravar, o id precisa viajar dentro do próprio objeto.
 */
export interface InicialComCamada extends TransformacaoInicial {
  camadaId: string;
}

/** Lê todo o registro para ser gravado no navegador. */
export function exportarIniciais(): InicialComCamada[] {
  return Array.from(iniciais, ([camadaId, t]) => ({
    camadaId,
    x: t.x,
    y: t.y,
    escalaX: t.escalaX,
    escalaY: t.escalaY,
    angulo: t.angulo,
  }));
}

/**
 * Repovoa o registro a partir do que veio do navegador.
 * Cada campo é validado: valor inválido vira o neutro, em vez de contaminar
 * a matemática do desfazer.
 */
export function importarIniciais(lista: unknown): void {
  iniciais.clear();
  if (!Array.isArray(lista)) return;

  for (const item of lista) {
    if (typeof item !== "object" || item === null) continue;
    const r = item as Record<string, unknown>;
    if (typeof r.camadaId !== "string" || r.camadaId.length === 0) continue;

    const num = (v: unknown, padrao: number) =>
      typeof v === "number" && Number.isFinite(v) ? v : padrao;

    iniciais.set(r.camadaId, {
      x: num(r.x, 0),
      y: num(r.y, 0),
      escalaX: Math.max(0.001, num(r.escalaX, 1)),
      escalaY: Math.max(0.001, num(r.escalaY, 1)),
      angulo: num(r.angulo, 0),
    });
  }
}