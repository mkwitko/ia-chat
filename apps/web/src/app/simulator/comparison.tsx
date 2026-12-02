import { Used } from './chat';
import type { Comparison as Pair, SimulationReply } from './simulator-api';
import { SimulatorCopy as Copy } from './simulator-copy';

// Spec 10: the two answers next to each other (stacked on a phone). Authorship is a label.

export function Comparison({ pair }: Readonly<{ pair: Pair }>) {
  return (
    <section aria-label={Copy.compareTitle} className="grid gap-3 px-4 md:px-0">
      <h2 className="text-base font-semibold">{Copy.compareTitle}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <Column label={Copy.formal} reply={pair.formal} />
        <Column label={Copy.informal} reply={pair.informal} />
      </div>
    </section>
  );
}

function Column({ label, reply }: Readonly<{ label: string; reply: SimulationReply }>) {
  return (
    <div className="grid content-start gap-2 rounded-xl border bg-card p-3">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="text-base break-words whitespace-pre-wrap">{reply.text}</p>
      <Used reply={reply} />
    </div>
  );
}
