import { dateFormat } from '@/i18n/locale';

// H-183: the banner shows in the last 7 days of a courtesy plan; before that and after the end
// (the account is restricted then, and the billing screen takes over) it stays away.
const WARNING_DAYS = 7;
const MS_PER_DAY = 86_400_000;
const DATE = dateFormat({
  day: '2-digit',
  month: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** "dd/mm" when the plan ends within a week, otherwise null. */
export function planEndBannerDate(endsAt: string | null, now: Date): string | null {
  if (!endsAt) return null;
  const left = new Date(endsAt).getTime() - now.getTime();
  return left > 0 && left <= WARNING_DAYS * MS_PER_DAY ? DATE.format(new Date(endsAt)) : null;
}
