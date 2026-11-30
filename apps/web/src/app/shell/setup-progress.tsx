import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { NavLink, useLocation } from 'react-router';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { useOnboarding } from '../onboarding/onboarding-api';
import { STEP_INFO } from '../onboarding/onboarding-copy';
import { ProgressBar } from '../screens/progress-bar';
import { progressOf, type SetupProgress } from './setup-model';

export const SetupCopy = defineMessages({
  [Locale.ptBR]: {
    label: (done: number, total: number) =>
      `Primeiros passos · ${String(done)} de ${String(total)}`,
    next: 'Próximo passo',
    continue: 'Continuar configuração',
  },
  [Locale.enUS]: {},
});

/** Unfinished setup, or null once every step is settled (and while it loads). */
export function useSetupProgress(): SetupProgress | null {
  const data = useOnboarding().data;
  return data ? progressOf(data, (step) => STEP_INFO[step].title) : null;
}

/** The sidebar card steps aside where the page already shows the setup (wizard, Início, the settings pages). */
function useShownProgress(): SetupProgress | null {
  const progress = useSetupProgress();
  const { pathname } = useLocation();
  // Início has its own "Próximo passo" card: one reminder per screen, not three.
  const ownCount =
    pathname.startsWith(Route.more) || pathname === Route.onboarding || pathname === Route.home;
  return ownCount ? null : progress;
}

const linkState = ({ isActive }: { isActive: boolean }) =>
  cn(
    'grid gap-2 rounded-2xl bg-muted p-3.5 transition-colors rail:p-2 hover:bg-[color-mix(in_oklch,var(--muted),var(--foreground)_5%)]',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    isActive && 'ring-1 ring-line-strong',
  );

/** Desktop sidebar: "Configuração · X de N", the bar and the step that is next. */
export function SetupProgressCard() {
  const progress = useShownProgress();
  if (!progress) return null;
  const label = SetupCopy.label(progress.done, progress.total);
  return (
    <NavLink to={Route.onboarding} className={linkState} title={label}>
      <span className="text-xs font-semibold rail:sr-only">{label}</span>
      <ProgressBar value={progress.done} total={progress.total} label={label} />
      <span className="truncate text-xs text-muted-foreground rail:sr-only">
        {progress.currentTitle}
      </span>
    </NavLink>
  );
}
