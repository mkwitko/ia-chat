import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Locale, locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { api, ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { detailKey } from './inbox-api';
import { ensureOnline } from './online';

// H-227: the professional agreed a new time in the chat and the appointment moved by itself; the
// conversation says so, with "Desfazer" while the move can still be undone.

export const RescheduleOutcome = { moved: 'moved', failed: 'failed', undone: 'undone' } as const;
export type RescheduleOutcome = (typeof RescheduleOutcome)[keyof typeof RescheduleOutcome];

export interface ChatRescheduleView {
  id: string;
  outcome: RescheduleOutcome;
  /** Null: a new visit was booked (H-265). */
  fromStartsAt: string | null;
  toStartsAt: string;
  at: string;
  undoable: boolean;
}

export const RescheduleCopy = defineMessages({
  [Locale.ptBR]: {
    moved: (name: string, from: string, to: string) =>
      `Remarquei ${name} de ${from} para ${to} pelo que você escreveu.`,
    failed: (name: string, to: string) =>
      `Não consegui remarcar ${name} para ${to}: o horário já está ocupado. Remarque pela agenda.`,
    undone: (name: string, from: string) => `Remarcação desfeita: ${name} voltou para ${from}.`,
    booked: (name: string, to: string) =>
      `Marquei ${name} para ${to}, como vocês combinaram na conversa.`,
    bookFailed: (name: string, to: string) =>
      `Não marquei ${name} para ${to}: já há outro compromisso nesse horário. Marque pela agenda.`,
    bookUndone: (name: string, to: string) => `Marcação desfeita: ${name} saiu de ${to}.`,
    undo: 'Desfazer',
    done: 'Pronto. Voltou para o horário anterior.',
    bookingDone: 'Pronto. O horário saiu da agenda.',
    taken: 'O horário anterior já foi ocupado. Remarque pela agenda.',
    undoFailed: 'Não foi possível desfazer.',
  },
  [Locale.enUS]: {},
});

const WHEN = new Intl.DateTimeFormat(locale, {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const CONFLICT = 409;

const BOOKING_TEXT = {
  [RescheduleOutcome.moved]: RescheduleCopy.booked,
  [RescheduleOutcome.failed]: RescheduleCopy.bookFailed,
  [RescheduleOutcome.undone]: RescheduleCopy.bookUndone,
} satisfies Record<RescheduleOutcome, (name: string, to: string) => string>;

function textOf(item: ChatRescheduleView, name: string): string {
  const to = WHEN.format(new Date(item.toStartsAt));
  if (item.fromStartsAt === null) return BOOKING_TEXT[item.outcome](name, to);
  const from = WHEN.format(new Date(item.fromStartsAt));
  switch (item.outcome) {
    case RescheduleOutcome.moved:
      return RescheduleCopy.moved(name, from, to);
    case RescheduleOutcome.failed:
      return RescheduleCopy.failed(name, to);
    case RescheduleOutcome.undone:
      return RescheduleCopy.undone(name, from);
    default: {
      const never: never = item.outcome;
      return never;
    }
  }
}

function useUndo(conversationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api(`/api/agenda/chat-reschedules/${id}/undo`, { method: 'POST', body: {} }),
    onSettled: () => client.invalidateQueries({ queryKey: detailKey(conversationId) }),
  });
}

interface NoticeProps {
  conversationId: string;
  name: string;
  item: ChatRescheduleView;
}

export function RescheduleNotice({ conversationId, name, item }: Readonly<NoticeProps>) {
  const undo = useUndo(conversationId);
  return (
    <div className="grid max-w-[85%] justify-self-center gap-2 rounded-2xl bg-card px-4 py-3 text-sm shadow-card lg:max-w-xl">
      <p className="flex gap-2">
        <CalendarClock className="mt-0.5 size-4 shrink-0 text-jade-ink" aria-hidden="true" />
        <span>{textOf(item, name)}</span>
      </p>
      {item.undoable && (
        <Button
          variant="outline"
          className="justify-self-end"
          pending={undo.isPending}
          onClick={() => {
            if (!ensureOnline()) return;
            undo.mutate(item.id, {
              onSuccess: () =>
                toast(
                  item.fromStartsAt === null ? RescheduleCopy.bookingDone : RescheduleCopy.done,
                ),
              onError: (error) => {
                const taken = error instanceof ApiError && error.status === CONFLICT;
                notifyError(taken ? RescheduleCopy.taken : RescheduleCopy.undoFailed);
              },
            });
          }}
        >
          {RescheduleCopy.undo}
        </Button>
      )}
    </div>
  );
}
