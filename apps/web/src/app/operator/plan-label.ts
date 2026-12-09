import { locale } from '@/i18n/locale';
import { OperatorCopy as Copy } from './operator-copy';

const DATE = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });

/** "até 09/03/2027" for a plan with an end date, and nothing for one without (paid by Asaas). */
export function planUntil(endsAt: string | null): string {
  return endsAt ? Copy.planUntil(DATE.format(new Date(endsAt))) : '';
}

export const formatDate = (iso: string): string => DATE.format(new Date(iso));
