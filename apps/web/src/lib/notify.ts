import { toast } from 'sonner';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { takeFailedChange } from './query';

// Every error the panel shows says what happened, what to do, and, when a change failed, offers
// to send it again (Nielsen 9).

export const NotifyCopy = defineMessages({
  [Locale.ptBR]: {
    retry: 'Tentar de novo',
    hint: 'Confira a internet. Se continuar, fale com a gente em Ajuda.',
    saved: 'Alterações salvas.',
  },
  [Locale.enUS]: {},
});

const ERROR_MS = 10_000;
const ERROR_WITH_RETRY_MS = 20_000;

/** An error toast: the message, what to do, and "Tentar de novo" when a change just failed. */
export function notifyError(message: string, hint: string = NotifyCopy.hint) {
  const retry = takeFailedChange();
  return toast.error(message, {
    description: hint,
    // Every error closes by itself: 10 s to read it, 20 s when there is a retry to press.
    duration: retry ? ERROR_WITH_RETRY_MS : ERROR_MS,
    closeButton: true,
    ...(retry && {
      action: {
        label: NotifyCopy.retry,
        onClick: () => {
          retry().then(
            () => toast.success(NotifyCopy.saved),
            () => {
              notifyError(message, hint);
            },
          );
        },
      },
    }),
  });
}
