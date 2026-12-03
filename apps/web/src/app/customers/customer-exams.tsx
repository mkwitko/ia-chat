import { FileText } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { api } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { CardList, Note, Section } from '../screens/section';
import { dayLabel } from './customer-format';

// H-53: summaries of medical requests and exams the client sent (health data). Only the owner and
// the professional get them from the API; for anyone else the section does not show.

interface Exam {
  id: string;
  createdAt: string;
  summary: string;
}

const Copy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Pedidos médicos e exames',
    intro:
      'Resumo do que o cliente mandou em foto, só para você. O assistente não comenta o conteúdo. Some em 90 dias.',
    sent: (day: string) => `Enviado em ${day}`,
    erase: 'Apagar',
    failed: 'Não conseguimos apagar. Tente de novo.',
  },
  [Locale.enUS]: {},
});

const DELETE = 'DELETE';
const path = (customerId: string) => `/api/customers/${customerId}/exams`;

function useExams(customerId: string) {
  return useQuery({
    queryKey: [path(customerId)],
    queryFn: () => api<{ exams: Exam[] }>(path(customerId)),
    retry: false,
  });
}

function useErase(customerId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<unknown>(`${path(customerId)}/${id}`, { method: DELETE }),
    onSettled: () => client.invalidateQueries({ queryKey: [path(customerId)] }),
  });
}

export function ExamsSection({ customerId }: Readonly<{ customerId: string }>) {
  const exams = useExams(customerId);
  const erase = useErase(customerId);
  const list = exams.data?.exams ?? [];
  if (list.length === 0) return null;
  return (
    <Section icon={FileText} title={Copy.heading}>
      <Note>{Copy.intro}</Note>
      <CardList>
        {list.map((exam) => (
          <li key={exam.id} className="grid gap-2 px-4 py-3">
            <p>{exam.summary}</p>
            <p className="text-sm text-muted-foreground">{Copy.sent(dayLabel(exam.createdAt))}</p>
            <Button
              variant="outline"
              className="justify-self-start"
              pending={erase.isPending}
              onClick={() => {
                erase.mutate(exam.id, { onError: () => notifyError(Copy.failed) });
              }}
            >
              {Copy.erase}
            </Button>
          </li>
        ))}
      </CardList>
    </Section>
  );
}
