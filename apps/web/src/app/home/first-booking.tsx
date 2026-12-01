import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { useOnboarding } from '../onboarding/onboarding-api';
import { useFirstBookingSeen, type HomeView } from './home-api';

// The one celebrated moment of the panel: the first time a patient the assistant booked on its
// own actually came. Round 6 (30/11/2026): a notice that shows once per account and then closes,
// so the phone's Início stays short; it is marked seen as it shows.

const Copy = defineMessages({
  [Locale.ptBR]: {
    title: 'O assistente marcou um atendimento sozinho, e a pessoa veio.',
    body: 'É o primeiro de muitos. Você acompanha todos em Resultados.',
    ok: 'Que bom!',
  },
  [Locale.enUS]: {},
});

const SHOWN_MS = 12_000;

/** Fires the first-booking notice once, when the account has its first recovered booking. */
export function FirstBookingMoment({ home }: Readonly<{ home: HomeView }>) {
  const markSeen = useFirstBookingSeen();
  const assistantOn = useOnboarding().data?.current === null;
  const fired = useRef(false);
  const due = !home.firstBookingSeen && assistantOn && home.recovered.count > 0;
  const { mutate } = markSeen;
  useEffect(() => {
    if (!due || fired.current) return;
    fired.current = true;
    toast.success(Copy.title, {
      description: Copy.body,
      duration: SHOWN_MS,
      action: { label: Copy.ok, onClick: () => undefined },
    });
    mutate();
  }, [due, mutate]);
  return null;
}
