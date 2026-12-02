import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { flipTheme, isDark, useThemeChoice } from '@/lib/theme';

export const ThemeCopy = defineMessages({
  [Locale.ptBR]: {
    toDark: 'Usar tema escuro',
    toLight: 'Usar tema claro',
  },
  [Locale.enUS]: {},
});

/**
 * Aparência (owner, 02/12/2026): one icon button that shows the other theme (a moon on the light
 * panel, a sun on the dark one) and switches to it. Until pressed the panel follows the device;
 * switching back to the device's own theme goes back to following it.
 */
export function ThemeToggle({ labelled = false }: Readonly<{ labelled?: boolean }>) {
  const { choice, choose } = useThemeChoice();
  const dark = isDark(choice);
  const label = dark ? ThemeCopy.toLight : ThemeCopy.toDark;
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      aria-label={labelled ? undefined : label}
      title={label}
      onClick={() => {
        choose(flipTheme(choice));
      }}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        labelled ? 'w-full font-medium text-foreground' : 'size-11 justify-center',
      )}
    >
      <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {labelled && label}
    </button>
  );
}
