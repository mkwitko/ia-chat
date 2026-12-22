import { UserX } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { notifyError } from '@/lib/notify';
import { useMarkPersonal } from './inbox-api';
import { ensureOnline } from './online';

// H-221: a friend, family or a company's bot. The assistant never answers this contact, in this
// conversation or a later one; "Devolver ao assistente" unmarks it.

export const PersonalCopy = defineMessages({
  [Locale.ptBR]: {
    label: 'Contato pessoal',
    hint: 'Marcar como contato pessoal: o assistente nunca responde este contato.',
    done: 'Contato pessoal. O assistente não responde mais este contato.',
    failed: 'Não foi possível marcar como contato pessoal.',
    marked: 'Contato pessoal: o assistente não responde. Devolva para desmarcar.',
    event: 'Marcado como contato pessoal: o assistente não responde',
  },
  [Locale.enUS]: {},
});

export function PersonalButton({ conversationId }: Readonly<{ conversationId: string }>) {
  const mark = useMarkPersonal(conversationId);
  return (
    <Button
      variant="outline"
      pending={mark.isPending}
      title={PersonalCopy.hint}
      aria-label={PersonalCopy.hint}
      onClick={() => {
        if (!ensureOnline()) return;
        mark.mutate(undefined, {
          onSuccess: () => toast(PersonalCopy.done),
          onError: () => notifyError(PersonalCopy.failed),
        });
      }}
    >
      <UserX aria-hidden="true" />
      <span className="max-lg:sr-only">{PersonalCopy.label}</span>
    </Button>
  );
}
