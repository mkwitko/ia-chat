import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HANDOFF_LOOK } from './handoff-chip';
import { HandoffReason } from './inbox-api';
import { HandoffCopy } from './inbox-copy';

const NON_DIGITS = /\D/g;
// The banner is a field, not a chip: soft ground, the icon in the state colour, text in ink.
const BANNER_TONE: Record<HandoffReason, string> = {
  [HandoffReason.urgent]: 'border-b-2 border-danger bg-danger-soft text-danger',
  [HandoffReason.askedHuman]: 'bg-attention-soft text-attention',
};

interface BannerProps {
  reason: HandoffReason;
  /** The patient's number; without it there is nothing to call. */
  phone: string | null;
}

/** Top of the thread: why it needs you, what the patient was told, and a way to call them. */
export function HandoffBanner({ reason, phone }: Readonly<BannerProps>) {
  const { icon: Icon } = HANDOFF_LOOK[reason];
  const tone = BANNER_TONE[reason];
  const copy = HandoffCopy[reason];
  const urgent = reason === HandoffReason.urgent;
  return (
    <div
      role={urgent ? 'alert' : 'status'}
      className={cn('grid gap-2 border-b px-4 py-2 lg:px-6', tone)}
    >
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="text-sm text-foreground">
          <strong className="font-semibold">{copy.banner}</strong> {copy.told}
        </p>
      </div>
      {phone && (
        <Button
          asChild
          variant={urgent ? 'default' : 'outline'}
          className="min-h-11 w-full sm:w-fit"
        >
          <a href={`tel:+${phone.replace(NON_DIGITS, '')}`}>
            <Phone aria-hidden="true" />
            {copy.call}
          </a>
        </Button>
      )}
    </div>
  );
}
