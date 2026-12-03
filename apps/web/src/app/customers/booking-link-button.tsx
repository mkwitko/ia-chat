import { CalendarPlus } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { api } from '@/lib/api';
import { notifyError } from '@/lib/notify';

// H-83: "Link para marcar" on the client page and in the conversation header. Makes (or
// reuses) the client's personal booking link and copies it with the text to paste.

const Copy = defineMessages({
  [Locale.ptBR]: {
    label: 'Link para marcar',
    copied: 'Link copiado com a mensagem. Cole no WhatsApp do cliente.',
    copyFailed: 'Não deu para copiar. Copie o link abaixo:',
    failed: 'Não conseguimos gerar o link. Tente de novo.',
  },
  [Locale.enUS]: {},
});

const POST = 'POST';

async function copyText(text: string, url: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(Copy.copied);
  } catch {
    toast(Copy.copyFailed, { description: url, duration: Infinity });
  }
}

interface ButtonProps {
  contactId: string;
  /** The conversation header has room for the icon only on phones. */
  compact?: boolean;
  className?: string;
}

export function BookingLinkButton({
  contactId,
  compact = false,
  className,
}: Readonly<ButtonProps>) {
  const make = useMutation({
    mutationFn: () =>
      api<{ url: string; text: string }>(`/api/customers/${contactId}/booking-link`, {
        method: POST,
      }),
    onSuccess: ({ text, url }) => copyText(text, url),
    onError: () => notifyError(Copy.failed),
  });
  return (
    <Button
      variant="outline"
      className={className}
      pending={make.isPending}
      onClick={() => {
        make.mutate();
      }}
    >
      <CalendarPlus aria-hidden="true" />
      <span className={compact ? 'max-sm:sr-only' : undefined}>{Copy.label}</span>
    </Button>
  );
}
