import { useState } from 'react';
import { Locale } from '@/i18n/locale';
import { formatPhone } from '@/lib/phone';
import { defineMessages } from '@/i18n/messages';
import { Button } from '@/components/ui/button';
import { RiseItem } from '../screens/rise';
import { commitOrRestore, useLeaving } from '@/components/ui/undo';
import { feedback } from '../setup/feedback';
import { AgendaCopy } from './agenda-copy';
import { dayOf, lastDayOf, shortDay, timeLabel } from './agenda-dates';
import { acceptsLabel } from './waitlist-model';
import { WaitlistEdit } from './waitlist-edit';
import { useRemoveWaitlist, type WaitlistItem } from './agenda-api';

// M-09 (spec 10, "Agenda"): who asked the assistant to be told when a slot opens on this day.
// When a time frees up, the assistant offers it to the first in line; the owner can take
// someone off the list.

const Copy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Lista de espera',
    intro:
      'Se um horário vagar, o assistente avisa o primeiro da fila que aceita aquele período e dia; quem escolheu período ou dia passa na frente de quem aceita qualquer um. O horário fica guardado para ele por 30 minutos.',
    until: (day: string) => `até ${day}`,
    place: (position: number) => `${String(position)}º da fila`,
    at: (day: string, time: string) => `${day} às ${time}`,
    held: (when: string, until: string) => `Vaga de ${when} guardada até ${until}`,
    edit: 'Editar',
    editLabel: (name: string) => `Editar o que ${name} aceita`,
    remove: 'Tirar da lista',
    removeLabel: (name: string) => `Tirar ${name} da lista de espera`,
    removed: 'Removido da lista de espera.',
  },
  [Locale.enUS]: {},
});

const SEPARATOR = ' · ';

interface SectionProps {
  items: WaitlistItem[];
  timezone: string;
  /** Week view: the explanation once is enough; each day keeps only the names. */
  compact: boolean;
}

export function WaitlistSection({ items, timezone, compact }: Readonly<SectionProps>) {
  if (items.length === 0) return null;
  return (
    <section aria-label={Copy.heading} className="grid min-w-0 grid-cols-1 gap-1 px-4 pt-2 md:px-0">
      <h3 className="text-sm font-semibold">
        {Copy.heading} <span className="font-normal text-muted-foreground">· {items.length}</span>
      </h3>
      {!compact && <p className="text-sm text-muted-foreground">{Copy.intro}</p>}
      <ol className="mt-1 divide-y rounded-xl border border-dashed">
        {items.map((item, index) => (
          <WaitlistRow key={item.id} item={item} position={index + 1} timezone={timezone} />
        ))}
      </ol>
    </section>
  );
}

interface RowProps {
  item: WaitlistItem;
  /** First come first: the order the offers follow (H-131). */
  position: number;
  timezone: string;
}

function WaitlistRow({ item, position, timezone }: Readonly<RowProps>) {
  const { gone, leave } = useLeaving();
  const [editing, setEditing] = useState(false);
  const name =
    item.patientName ?? (item.patientPhone ? formatPhone(item.patientPhone) : AgendaCopy.noPatient);
  if (gone) return null;
  return (
    <RiseItem className="flex min-h-[56px] items-center gap-3 py-1 pr-1 pl-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block text-sm text-muted-foreground">
          {detailsOf({ item, position, timezone })}
        </span>
        {item.offer && <HeldLine offer={item.offer} timezone={timezone} />}
        {editing && (
          <WaitlistEdit
            item={item}
            onDone={() => {
              setEditing(false);
            }}
          />
        )}
      </span>
      {!editing && (
        <RowActions
          item={item}
          name={name}
          onEdit={() => {
            setEditing(true);
          }}
          leave={leave}
        />
      )}
    </RiseItem>
  );
}

interface ActionsProps {
  item: WaitlistItem;
  name: string;
  onEdit: () => void;
  leave: ReturnType<typeof useLeaving>['leave'];
}

function RowActions({ item, name, onEdit, leave }: Readonly<ActionsProps>) {
  const remove = useRemoveWaitlist();
  return (
    <>
      <Button
        variant="ghost"
        className="min-h-11"
        aria-label={Copy.editLabel(name)}
        onClick={onEdit}
      >
        {Copy.edit}
      </Button>
      <Button
        variant="ghost"
        className="min-h-11"
        aria-label={Copy.removeLabel(name)}
        pending={remove.isPending}
        onClick={() => {
          leave({
            message: Copy.removed,
            commit: (restore) => {
              commitOrRestore(() => remove.mutateAsync(item.id), restore, feedback.onError);
            },
          });
        }}
      >
        {Copy.remove}
      </Button>
    </>
  );
}

function detailsOf({ item, position, timezone }: RowProps): string {
  return [
    Copy.place(position),
    item.serviceName,
    Copy.until(shortDay(lastDayOf(item.windowEnd, timezone))),
    acceptsLabel(item),
  ]
    .filter(Boolean)
    .join(SEPARATOR);
}

function HeldLine({
  offer,
  timezone,
}: Readonly<{ offer: NonNullable<WaitlistItem['offer']>; timezone: string }>) {
  const when = Copy.at(
    shortDay(dayOf(offer.startsAt, timezone)),
    timeLabel(offer.startsAt, timezone),
  );
  return (
    <span className="mt-0.5 block text-sm font-medium text-primary">
      {Copy.held(when, timeLabel(offer.expiresAt, timezone))}
    </span>
  );
}
