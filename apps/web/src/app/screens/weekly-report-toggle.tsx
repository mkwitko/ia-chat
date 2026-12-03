import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { notifyError } from '@/lib/notify';
import { api } from '@/lib/api';
import { SwitchRow } from '../growth/switch-row';

// Research 09 #2: the Monday report (e-mail and notification) is on by default; turned off here.

const PATH = '/api/notifications/weekly-report';
const KEY = ['weekly-report'] as const;
const PUT = 'PUT';

export const WeeklyReportCopy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Notificações',
    label: 'Resumo da semana',
    hint: 'Toda segunda, às 8h, por e-mail e notificação: conversas respondidas, agendamentos do assistente, comparecimentos, valor recuperado e perguntas esperando você. Sem nome de paciente.',
    failed: 'Não conseguimos salvar. Tente de novo.',
  },
  [Locale.enUS]: {},
});

interface Setting {
  enabled: boolean;
}

/** One switch; the change saves at once and comes back on failure. */
export function WeeklyReportToggle() {
  const id = useId();
  const client = useQueryClient();
  const setting = useQuery({ queryKey: KEY, queryFn: () => api<Setting>(PATH) });
  const save = useMutation({
    mutationFn: (enabled: boolean) => api<Setting>(PATH, { method: PUT, body: { enabled } }),
    onSuccess: (data) => client.setQueryData(KEY, data),
    onError: () => notifyError(WeeklyReportCopy.failed),
  });
  const checked = save.isPending ? save.variables : (setting.data?.enabled ?? true);
  return (
    <div className="rounded-xl bg-muted/50 p-4">
      <SwitchRow
        id={id}
        label={WeeklyReportCopy.label}
        hint={WeeklyReportCopy.hint}
        checked={checked}
        disabled={!setting.data || save.isPending}
        onChange={(enabled) => {
          save.mutate(enabled);
        }}
      />
    </div>
  );
}
