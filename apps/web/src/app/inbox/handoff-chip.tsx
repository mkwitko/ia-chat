import { Hand, Siren, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HandoffReason } from './inbox-api';
import { HandoffCopy } from './inbox-copy';

// Urgency reads as danger (own icon, own words, strong border); a plain request stays attention.
export const HANDOFF_LOOK: Record<HandoffReason, { icon: LucideIcon; tone: string }> = {
  [HandoffReason.urgent]: {
    icon: Siren,
    tone: 'border border-danger/50 bg-danger-soft text-danger',
  },
  [HandoffReason.askedHuman]: { icon: Hand, tone: 'bg-attention-soft text-attention' },
};

/** Why the assistant passed the conversation on; replaces the generic "Precisa de você". */
export function HandoffChip({ reason }: Readonly<{ reason: HandoffReason }>) {
  const { icon: Icon, tone } = HANDOFF_LOOK[reason];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
        tone,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {HandoffCopy[reason].chip}
    </span>
  );
}
