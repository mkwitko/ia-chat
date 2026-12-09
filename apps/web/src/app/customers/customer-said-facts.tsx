import { MessageSquareQuote } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Locale } from '@/i18n/locale';
import { notifyError } from '@/lib/notify';
import { CardList, Note, Section } from '../screens/section';
import { PreferencesCopy as Copy } from './preferences-copy';
import {
  FactAction,
  FactKind,
  FactSource,
  useDecideFact,
  useSaidFacts,
  type SaidFact,
} from './said-facts-api';

// JOR-03 (H-127): what the client said about himself in the conversation (period, days, service
// of interest), with origin and date. The owner confirms it (it joins Preferências) or removes it.

const DAY: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit' };
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(Locale.ptBR, DAY);
const andList = new Intl.ListFormat(Locale.ptBR, { type: 'conjunction' });

function factText(fact: SaidFact): string {
  switch (fact.kind) {
    case FactKind.preferredPeriod:
      return fact.period ? Copy.saidPeriod[fact.period] : '';
    case FactKind.preferredWeekdays:
      return `${Copy.saidDays} ${andList.format(fact.weekdays.map((day) => Copy.weekdayNames[day] ?? ''))}`;
    case FactKind.serviceInterest:
      return `${Copy.saidService} ${fact.serviceName ?? ''}`;
    default: {
      const never: never = fact.kind;
      return never;
    }
  }
}

function originText(fact: SaidFact): string {
  return fact.source === FactSource.patient
    ? `${Copy.saidBy} ${dayLabel(fact.saidAt)}`
    : `${Copy.confirmedBy} ${dayLabel(fact.confirmedAt ?? fact.saidAt)}`;
}

/** Shown only when the client said something; nothing to read otherwise. */
export function SaidFactsSection({ customerId }: Readonly<{ customerId: string }>) {
  const facts = useSaidFacts(customerId).data?.facts ?? [];
  if (facts.length === 0) return null;
  return (
    <Section icon={MessageSquareQuote} title={Copy.saidHeading}>
      <Note>{Copy.saidHint}</Note>
      <CardList>
        {facts.map((fact) => (
          <FactRow key={fact.kind} customerId={customerId} fact={fact} />
        ))}
      </CardList>
    </Section>
  );
}

function useFactAction(customerId: string, kind: FactKind) {
  const decide = useDecideFact(customerId);
  const run = (action: FactAction) => {
    decide.mutate(
      { kind, action },
      {
        onSuccess: () =>
          toast.success(action === FactAction.confirm ? Copy.confirmed : Copy.removed),
        onError: () => notifyError(Copy.failed),
      },
    );
  };
  return { decide, run };
}

function FactRow({ customerId, fact }: Readonly<{ customerId: string; fact: SaidFact }>) {
  const { decide, run } = useFactAction(customerId, fact.kind);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
      <div className="grid min-w-0 flex-1 basis-48 gap-0.5">
        <p className="font-medium">{factText(fact)}</p>
        <p className="text-sm text-muted-foreground">{originText(fact)}</p>
      </div>
      <div className="flex gap-2">
        {fact.source === FactSource.patient && (
          <Button
            variant="outline"
            disabled={decide.isPending}
            onClick={() => {
              run(FactAction.confirm);
            }}
          >
            {Copy.confirm}
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={decide.isPending}
          onClick={() => {
            run(FactAction.remove);
          }}
        >
          {Copy.remove}
        </Button>
      </div>
    </li>
  );
}
