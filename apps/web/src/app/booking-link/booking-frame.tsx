import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import { compactDayTitle, dayOf, timeLabel } from '../agenda/agenda-dates';
import { PublicBookingCopy as Copy } from './booking-copy';
import { whatsappUrl, type Booked } from './booking-link-api';

// H-83: the plain card of the client's booking page and its end states.

export const whenOf = (startsAt: string, timezone: string) =>
  Copy.summary(compactDayTitle(dayOf(startsAt, timezone)), timeLabel(startsAt, timezone));

interface DoneProps {
  title: string;
  booked: Booked;
  timezone: string;
  whatsapp: string | null;
  children?: ReactNode;
}

/** The booked time, and the WhatsApp way to change it. */
export function Done({ title, booked, timezone, whatsapp, children }: Readonly<DoneProps>) {
  return (
    <Frame title={title} message={Copy.done(booked.serviceName, whenOf(booked.startsAt, timezone))}>
      {children && <p className="text-center text-sm text-muted-foreground">{children}</p>}
      {whatsapp && <WhatsappButton phone={whatsapp} />}
    </Frame>
  );
}

export function WhatsappButton({ phone }: Readonly<{ phone: string }>) {
  return (
    <Button asChild variant="outline" className="justify-self-center">
      <a href={whatsappUrl(phone)} target="_blank" rel="noreferrer">
        {Copy.whatsappAction}
      </a>
    </Button>
  );
}

/** A plain card: the client's page carries the practice, not our product brand. */
export function Frame({
  title,
  message,
  children,
}: Readonly<{ title: string; message?: string; children?: ReactNode }>) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center gap-6 px-4 py-10">
      <div className="grid gap-5 rounded-3xl bg-card p-5 shadow-card sm:p-8">
        <div className="grid justify-items-center gap-3 text-center">
          <EmptyArtDrawing art={EmptyArt.agenda} />
          <p className="text-sm font-semibold text-muted-foreground">{Copy.title}</p>
          <h1 className="text-xl text-balance">{title}</h1>
        </div>
        {message && <p className="text-center text-pretty">{message}</p>}
        {children}
      </div>
    </main>
  );
}
