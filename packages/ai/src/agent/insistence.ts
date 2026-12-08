// H-122 (review item 20): the insistence rule ("on the second request, hand off") used to rely on
// the model reading the last 20 messages. The code keeps a counter per conversation and kind (no
// text) and the state says it; the rule itself stays in the prompt.

export const InsistenceKind = {
  discount: 'discount',
  exception: 'exception',
  outOfHours: 'out_of_hours',
  healthAdvice: 'health_advice',
} as const;
export type InsistenceKind = (typeof InsistenceKind)[keyof typeof InsistenceKind];
export type InsistenceCounts = Partial<Record<InsistenceKind, number>>;

const LABEL: Readonly<Record<InsistenceKind, string>> = {
  [InsistenceKind.discount]: 'pedidos de desconto ou de preço diferente',
  [InsistenceKind.exception]: 'pedidos de exceção a uma regra',
  [InsistenceKind.healthAdvice]:
    'pedidos de indicação de saúde (remédio, exercício, cuidado em casa)',
  [InsistenceKind.outOfHours]: 'respostas suas de que o consultório não atende no horário pedido',
};
const INTRO =
  'Contagem do sistema nesta conversa, contando a mensagem atual (use na regra da insistência; se a mensagem atual não repete o pedido, ela não é a segunda vez):';

/** One line per kind already seen; empty when none. */
export function insistenceLine(counts: InsistenceCounts | undefined): string {
  const seen = Object.values(InsistenceKind).filter((kind) => (counts?.[kind] ?? 0) > 0);
  if (!seen.length) return '';
  return [INTRO, ...seen.map((kind) => `- ${LABEL[kind]}: ${String(counts?.[kind])}`)].join('\n');
}
