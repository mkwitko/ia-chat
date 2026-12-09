import { Phone } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatPhone } from '@/lib/phone';
import { customerPath } from '@/routes';
import { dayOf, shortDay, timeLabel } from '../agenda/agenda-dates';
import { Folded } from '../screens/folded';
import { RiseItem } from '../screens/rise';
import { CardList } from '../screens/section';
import { RiskReason, type CallItem, type HomeView } from './home-api';

// JOR-06 (H-132): unconfirmed bookings of the next two days with a no-show signal, each with the
// reasons in words. A suggestion to call, never a score: nothing is cancelled, blocked or charged.

const Copy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Vale confirmar por telefone',
    call: 'Ligar',
    noName: 'Sem nome',
    reasons: {
      [RiskReason.firstVisit]: 'Primeira vez',
      [RiskReason.earlierNoShow]: 'Já faltou antes',
      [RiskReason.bookedFarAhead]: 'Marcou com mais de 7 dias',
      [RiskReason.rescheduledOften]: 'Remarcou 2 vezes ou mais',
      [RiskReason.reminderUnanswered]: 'Não respondeu o lembrete',
    } satisfies Record<RiskReason, string>,
  },
  [Locale.enUS]: {},
});
const SEPARATOR = ' · ';
const TEL = 'tel:';

export function CallSection({ home }: Readonly<{ home: HomeView }>) {
  const items = home.confirmByPhone;
  if (items.length === 0) return null;
  return (
    <Folded title={Copy.heading} count={items.length}>
      <CardList>
        {items.map((item, index) => (
          <CallRow key={item.id} item={item} timezone={home.timezone} index={index} />
        ))}
      </CardList>
    </Folded>
  );
}

function CallRow({
  item,
  timezone,
  index,
}: Readonly<{ item: CallItem; timezone: string; index: number }>) {
  const name = item.patientName ? formatPhone(item.patientName) : Copy.noName;
  return (
    <RiseItem
      index={index}
      className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center"
    >
      <span className="grid gap-0.5">
        <Link to={customerPath(item.contactId)} className="font-semibold text-pretty">
          {name}
        </Link>
        <span className="text-sm text-muted-foreground tabular-nums">
          {shortDay(dayOf(item.startsAt, timezone))} {timeLabel(item.startsAt, timezone)}
          {SEPARATOR}
          {item.serviceName}
        </span>
        <span className="text-sm">
          {item.reasons.map((reason) => Copy.reasons[reason]).join(SEPARATOR)}
        </span>
      </span>
      {item.phone && (
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <a href={`${TEL}${item.phone}`}>
            <Phone aria-hidden="true" />
            {Copy.call} {formatPhone(item.phone)}
          </a>
        </Button>
      )}
    </RiseItem>
  );
}
