import { Check } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { useOnboarding } from '../onboarding/onboarding-api';
import { useFirstBookingSeen, type HomeView } from './home-api';

// The one celebrated moment of the panel: the first time a patient the assistant booked on its
// own actually came. Shown once per account (round 3; was per browser), in the "ok" state colour (jade is the assistant only).

const Copy = defineMessages({
  [Locale.ptBR]: {
    title: 'O assistente marcou um atendimento sozinho, e a pessoa veio.',
    body: 'É o primeiro de muitos. Você acompanha todos em Resultados.',
    ok: 'Que bom!',
  },
  [Locale.enUS]: {},
});

const HEADING_ID = 'first-booking-heading';

export function FirstBookingMoment({ home }: Readonly<{ home: HomeView }>) {
  // Hidden at once on tap; the server keeps it closed for everyone of the account.
  const [open, setOpen] = useState(true);
  const markSeen = useFirstBookingSeen();
  const assistantOn = useOnboarding().data?.current === null;
  if (!open || home.firstBookingSeen || !assistantOn || home.recovered.count === 0) return null;
  const close = () => {
    setOpen(false);
    markSeen.mutate();
  };
  return (
    <section
      aria-labelledby={HEADING_ID}
      className="mx-4 mt-8 grid gap-4 rounded-xl border bg-card p-5 shadow-card sm:flex sm:items-start md:mx-0"
    >
      <span className="moment-in grid size-10 shrink-0 place-items-center rounded-full bg-ok text-card">
        <Check className="size-5" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <div className="grid flex-1 gap-1">
        <h2 id={HEADING_ID} className="text-lg text-pretty">
          {Copy.title}
        </h2>
        <p className="text-pretty text-muted-foreground">{Copy.body}</p>
      </div>
      <Button variant="outline" className="justify-self-start" onClick={close}>
        {Copy.ok}
      </Button>
    </section>
  );
}
