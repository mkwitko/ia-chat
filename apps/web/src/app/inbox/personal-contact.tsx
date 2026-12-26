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
    suggestion:
      'Não parece paciente. Se for amigo, família ou empresa, marque como contato pessoal e o assistente para de responder.',
    event: 'Marcado como contato pessoal: o assistente não responde',
  },
  [Locale.enUS]: {},
});

interface PersonalButtonProps {
  conversationId: string;
  /** The header has room only for the icon on a phone; the suggestion always shows the words. */
  labelled?: boolean;
}

export function PersonalButton({
  conversationId,
  labelled = false,
}: Readonly<PersonalButtonProps>) {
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
      <span className={labelled ? undefined : 'max-lg:sr-only'}>{PersonalCopy.label}</span>
    </Button>
  );
}

/** H-270: shown in the conversation when the contact does not look like a patient. */
export function PersonalSuggestion({ conversationId }: Readonly<{ conversationId: string }>) {
  return (
    <div className="grid max-w-sm justify-items-center gap-3 justify-self-center rounded-2xl bg-muted p-4 text-center text-sm">
      <p>{PersonalCopy.suggestion}</p>
      <PersonalButton conversationId={conversationId} labelled />
    </div>
  );
}
