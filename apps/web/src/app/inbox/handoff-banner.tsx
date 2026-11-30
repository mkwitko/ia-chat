import { cn } from '@/lib/utils';
import { HANDOFF_LOOK } from './handoff-chip';
import { HandoffReason } from './inbox-api';
import { HandoffCopy } from './inbox-copy';

/** Top of the thread: why it needs you and what the patient was already told. */
export function HandoffBanner({ reason }: Readonly<{ reason: HandoffReason }>) {
  const { icon: Icon, tone } = HANDOFF_LOOK[reason];
  const copy = HandoffCopy[reason];
  return (
    <div
      role={reason === HandoffReason.urgent ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 border-b px-4 py-3 lg:px-6', tone)}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <p className="text-sm text-foreground">
        <strong className="font-semibold">{copy.banner}</strong> {copy.told}
      </p>
    </div>
  );
}
