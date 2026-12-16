import type { EmailMessage } from '@app/core';
import type { DayDigest } from './daily-digest.ts';

// H-79: the operator's daily e-mail (pt-BR). Per tenant: counts, failure kinds, AI cost and a link
// to the operator page. No message text, no contact name (RN-38).

const MICRO_PER_USD = 1_000_000;
const COST_DIGITS = 4;
const NO_COST = 0n;
const OPERATOR_PATH = '/operador';
const CLIENT_PARAM = 'cliente';

const usd = (micro: bigint) => (Number(micro) / MICRO_PER_USD).toFixed(COST_DIGITS);

function kindsLine(digest: DayDigest): string {
  const entries = Object.entries(digest.kinds);
  if (entries.length === 0) return 'nenhum';
  const list = entries.map(([kind, count]) => `${kind} ${String(count)}`).join(', ');
  return `${String(entries.length)} (${list})`;
}

export const DailyCopy = {
  subject: 'Avaliação diária das respostas',
  intro: 'Resumo do dia anterior, por cliente:',
  tenant: (digest: DayDigest, link: string) =>
    [
      `${digest.tenantName} (${digest.day})`,
      `- Avaliadas: ${String(digest.graded)}, reprovadas: ${String(digest.failed)}`,
      `- Tipos de falha: ${kindsLine(digest)}`,
      `- Conversas sem resposta: ${String(digest.unanswered)}`,
      `- Bloqueios de validação: ${String(digest.validationBlocks)}`,
      `- Custo de IA: US$ ${usd(digest.costMicroUsd)}`,
      `- Abrir: ${link}`,
    ].join('\n'),
};

/** Whether anything happened worth an e-mail: a grade, an unanswered chat, a block or a cost. */
export function hasActivity(digests: readonly DayDigest[]): boolean {
  return digests.some(
    (digest) =>
      digest.graded > 0 ||
      digest.unanswered > 0 ||
      digest.validationBlocks > 0 ||
      digest.costMicroUsd > NO_COST,
  );
}

export function dailyReviewEmail({
  to,
  digests,
  panelUrl,
}: {
  to: string;
  digests: readonly DayDigest[];
  panelUrl: string;
}): EmailMessage {
  const blocks = digests.map((digest) =>
    DailyCopy.tenant(
      digest,
      `${panelUrl}${OPERATOR_PATH}?${CLIENT_PARAM}=${encodeURIComponent(digest.tenantId)}`,
    ),
  );
  return { to, subject: DailyCopy.subject, text: [DailyCopy.intro, '', ...blocks].join('\n\n') };
}
