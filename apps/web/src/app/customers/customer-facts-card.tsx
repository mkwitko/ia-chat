import type { ReactNode } from 'react';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { useConversation } from '../inbox/inbox-api';
import { attendanceOf, messagesOf } from './customer-facts';
import { dayLabel, dayTimeLabel } from './customer-format';
import { OriginLabel } from './customers-labels';
import type { CustomerDetail } from './customers-types';

const plural = (count: number, one: string, many: string) =>
  count === 1 ? one : many.replace('#', String(count));

const Copy = defineMessages({
  [Locale.ptBR]: {
    label: 'Resumo do cliente',
    next: 'Próximo atendimento',
    noNext: 'Nenhum marcado',
    history: 'Atendimentos',
    noHistory: 'Ainda não veio',
    came: (count: number) => plural(count, 'Veio 1 vez', 'Veio # vezes'),
    missed: (count: number) => plural(count, 'faltou 1', 'faltou #'),
    talk: 'Conversa',
    noTalk: 'Nenhuma mensagem',
    messages: (patient: number, total: number) =>
      `${plural(total, '1 mensagem', '# mensagens')}, ${plural(patient, '1 do cliente', '# do cliente')}`,
    lastAt: (day: string) => `Última em ${day}`,
    origin: 'Como chegou',
  },
  [Locale.enUS]: {},
});

/** Spec 10, "Cliente": the facts at a glance (next visit, history, conversation, origin). */
export function CustomerFacts({ customer }: Readonly<{ customer: CustomerDetail }>) {
  const { came, missed } = attendanceOf(customer.appointments);
  const history =
    came + missed === 0
      ? Copy.noHistory
      : [Copy.came(came), missed > 0 ? Copy.missed(missed) : null].filter(Boolean).join(', ');
  return (
    <dl
      aria-label={Copy.label}
      className="mx-4 mt-4 grid gap-4 rounded-2xl bg-card p-5 shadow-card sm:grid-cols-2 md:mx-0 md:grid-cols-4 md:p-6"
    >
      <Fact term={Copy.next}>
        {customer.nextAppointmentAt ? dayTimeLabel(customer.nextAppointmentAt) : Copy.noNext}
      </Fact>
      <Fact term={Copy.history}>{history}</Fact>
      <ConversationFact conversationId={customer.conversationId} />
      <Fact term={Copy.origin}>{OriginLabel[customer.origin]}</Fact>
    </dl>
  );
}

function ConversationFact({ conversationId }: Readonly<{ conversationId: string | null }>) {
  const conversation = useConversation(conversationId ?? '');
  if (!conversationId) return <Fact term={Copy.talk}>{Copy.noTalk}</Fact>;
  const tally = conversation.data ? messagesOf(conversation.data.messages) : null;
  return (
    <Fact term={Copy.talk}>
      {tally && (
        <>
          {tally.total === 0 ? Copy.noTalk : Copy.messages(tally.fromPatient, tally.total)}
          {tally.lastAt && (
            <span className="block text-sm text-muted-foreground">
              {Copy.lastAt(dayLabel(tally.lastAt))}
            </span>
          )}
        </>
      )}
    </Fact>
  );
}

function Fact({ term, children }: Readonly<{ term: string; children: ReactNode }>) {
  return (
    <div className="grid min-h-11 content-start gap-0.5">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="font-medium text-pretty">{children}</dd>
    </div>
  );
}
