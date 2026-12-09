import { DiagnosisKind, markNotified, unnotifiedDiagnoses, type Db } from '@app/db';
import type { Deliver } from '../notify/push.ts';
import type { Notice } from '../notify/reasons.ts';

// H-175, H-176: one push per finding, never a patient's name or message (RN-38). Findings of the
// same kind that open together share one push, so a bad day is one notification, not ten.

interface Copy {
  title: string;
  body: string;
  /** Panel path the notification opens. */
  url: string;
}

const CONVERSATIONS = '/conversas';
const AGENDA = '/agenda';
const WHATSAPP = '/mais/consultorio/whatsapp';

const COPY: Record<DiagnosisKind, Copy> = {
  [DiagnosisKind.tool_errors]: {
    title: 'O assistente está com falhas',
    body: 'Algumas ações dele, como agendar, falharam várias vezes hoje. Veja se algum paciente ficou sem resposta.',
    url: CONVERSATIONS,
  },
  [DiagnosisKind.handoff_spike]: {
    title: 'Mais conversas passando para você',
    body: 'Nas últimas 24 horas o assistente passou bem mais conversas para você do que o normal. Vale conferir.',
    url: CONVERSATIONS,
  },
  [DiagnosisKind.send_failures]: {
    title: 'Mensagens não estão chegando',
    body: 'Várias respostas não foram entregues pelo WhatsApp. Confira a conexão do WhatsApp.',
    url: WHATSAPP,
  },
  [DiagnosisKind.calendar_errors]: {
    title: 'Google Agenda instável',
    body: 'O assistente não conseguiu consultar o seu Google Agenda várias vezes. Enquanto isso ele não marca horários: passa o paciente para você.',
    url: AGENDA,
  },
  [DiagnosisKind.slow_replies]: {
    title: 'Respostas demorando',
    body: 'O assistente está levando mais tempo que o normal para responder.',
    url: CONVERSATIONS,
  },
  [DiagnosisKind.stuck_conversations]: {
    title: 'Pacientes sem resposta',
    body: 'Há conversas esperando resposta há horas. Abra as conversas e responda você mesmo.',
    url: CONVERSATIONS,
  },
  [DiagnosisKind.calendar_divergence]: {
    title: 'Agenda e Google Agenda diferentes',
    body: 'Um horário não bate entre o painel e o seu Google Agenda. Abra na agenda para conferir.',
    url: AGENDA,
  },
};

const TAG_PREFIX = 'diagnosis_';

export function noticeOf(kind: DiagnosisKind): Notice {
  const { title, body, url } = COPY[kind];
  return { title, body, url, tag: `${TAG_PREFIX}${kind}`, urgent: false };
}

/** Pushes every active finding not pushed yet, once, and marks it. A failed push is tried next run. */
export async function notifyOpened(
  deps: { db: Db; deliver: Deliver },
  { tenantId, now }: { tenantId: string; now: Date },
): Promise<void> {
  const { db, deliver } = deps;
  const pending = await db.withTenant(tenantId, (tx) => unnotifiedDiagnoses(tx));
  const kinds = new Set(pending.map((row) => row.kind));
  for (const kind of kinds) {
    const ofKind = pending.filter((row) => row.kind === kind);
    await deliver(tenantId, noticeOf(kind), { reason: kind, count: ofKind.length });
    await db.withTenant(tenantId, (tx) =>
      markNotified(
        tx,
        ofKind.map((row) => row.id),
        now,
      ),
    );
  }
}
