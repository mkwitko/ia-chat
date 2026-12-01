import { Bot, Clock, MessageCircle, type LucideIcon } from 'lucide-react';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { cn } from '@/lib/utils';
import { Autonomy, useAssistantSettings } from '../assistant/settings-api';
import { useOnboarding } from '../onboarding/onboarding-api';
import { useQrStatus } from '../whatsapp/qr-api';
import { ChannelStatus, useWhatsappStatus } from '../whatsapp/whatsapp-api';
import { useBilling } from '../billing/billing-api';
import { BillingCopy } from '../billing/billing-copy';

export const StatusCopy = defineMessages({
  [Locale.ptBR]: {
    label: 'Situação do atendimento',
    notActive: 'Assistente ainda não ativado',
    [Autonomy.approve]: 'Assistente: você aprova antes de enviar',
    [Autonomy.auto]: 'Assistente respondendo',
    [Autonomy.off]: 'Assistente desligado',
    whatsappOn: 'WhatsApp conectado',
    whatsappOff: 'WhatsApp não conectado',
  },
  [Locale.enUS]: {},
});

export const Tone = { assistant: 'assistant', ok: 'ok', idle: 'idle', problem: 'problem' } as const;
export type Tone = (typeof Tone)[keyof typeof Tone];

export interface StatusLine {
  icon: LucideIcon;
  text: string;
  tone: Tone;
}

// Shape as well as colour (rail): working is a filled dot, idle a hollow ring, a problem a diamond.
const DOT: Record<Tone, string> = {
  [Tone.assistant]: 'rounded-full bg-jade',
  [Tone.ok]: 'rounded-full bg-ok',
  [Tone.idle]: 'rounded-full border-2 border-muted-foreground',
  [Tone.problem]: 'rotate-45 rounded-[1px] bg-danger',
};

function useAssistantLine(): StatusLine | null {
  const onboarding = useOnboarding().data;
  const settings = useAssistantSettings().data;
  if (!onboarding || !settings) return null;
  if (onboarding.current) return { icon: Bot, text: StatusCopy.notActive, tone: Tone.idle };
  const working = settings.autonomy !== Autonomy.off;
  return {
    icon: Bot,
    text: StatusCopy[settings.autonomy],
    tone: working ? Tone.assistant : Tone.problem,
  };
}

/** True, false, or null while it loads. */
export function useWhatsappConnected(): boolean | null {
  const status = useWhatsappStatus().data;
  const qr = useQrStatus().data;
  if (!status) return null;
  return [status.channel, qr?.channel].some((one) => one?.status === ChannelStatus.connected);
}

function useWhatsappLine(): StatusLine | null {
  const on = useWhatsappConnected();
  if (on === null) return null;
  return on
    ? { icon: MessageCircle, text: StatusCopy.whatsappOn, tone: Tone.ok }
    : { icon: MessageCircle, text: StatusCopy.whatsappOff, tone: Tone.idle };
}

const SETUP = 'setup';

/** Before the first payment (setup fee + first month) the assistant does not answer patients. */
function usePaymentLine(): StatusLine | null {
  if (useBilling().data?.status !== SETUP) return null;
  return { icon: Clock, text: BillingCopy.awaitingLine, tone: Tone.idle };
}

/** The facts of the service, in words: assistant, WhatsApp, first payment. */
export function useStatusLines(): StatusLine[] {
  const lines = [useAssistantLine(), useWhatsappLine(), usePaymentLine()];
  return lines.filter((line): line is StatusLine => line !== null);
}

/** Sidebar footer and Início's status card: the same lines, the same look. */
export function ServiceStatus({
  className,
  inline = false,
}: Readonly<{ className?: string; inline?: boolean }>) {
  const lines = useStatusLines();
  return (
    <ul
      aria-label={StatusCopy.label}
      className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5', className)}
    >
      {lines.map((line) => (
        <Line key={line.text} line={line} inline={inline} />
      ))}
    </ul>
  );
}

function Line({
  line: { icon: Icon, text, tone },
  inline,
}: Readonly<{ line: StatusLine; inline: boolean }>) {
  return (
    <li
      title={text}
      className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground rail:justify-center"
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className={cn('min-w-0 text-pretty rail:sr-only', !inline && 'flex-1')}>{text}</span>
      <span className={cn('size-2 shrink-0', DOT[tone])} aria-hidden="true" />
    </li>
  );
}
