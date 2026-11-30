import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Moon, Sun, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ThemeChoice, useThemeChoice } from '@/lib/theme';

export const ThemeCopy = defineMessages({
  [Locale.ptBR]: {
    label: 'Aparência',
    [ThemeChoice.light]: 'Tema claro',
    [ThemeChoice.dark]: 'Tema escuro',
  },
  [Locale.enUS]: {},
});

type Picked = typeof ThemeChoice.light | typeof ThemeChoice.dark;
const OPTIONS: readonly { value: Picked; icon: LucideIcon }[] = [
  { value: ThemeChoice.light, icon: Sun },
  { value: ThemeChoice.dark, icon: Moon },
];

/**
 * "Aparência" (owner, 30/11/2026): a sun and a moon, each a toggle button. Nothing pressed means the
 * panel follows the device; pressing one keeps it (stored), pressing it again goes back to the device.
 */
export function ThemeToggle({ className }: Readonly<{ className?: string }>) {
  const { choice, choose } = useThemeChoice();
  return (
    <div role="group" aria-label={ThemeCopy.label} className={cn('grid gap-2', className)}>
      <span aria-hidden="true" className="text-xs font-medium text-muted-foreground rail:sr-only">
        {ThemeCopy.label}
      </span>
      <div className="flex w-fit gap-1 rounded-full bg-card p-1 ring-1 ring-line rail:flex-col">
        {OPTIONS.map(({ value, icon: Icon }) => {
          const pressed = choice === value;
          return (
            <button
              key={value}
              type="button"
              aria-label={ThemeCopy[value]}
              aria-pressed={pressed}
              title={ThemeCopy[value]}
              onClick={() => {
                choose(pressed ? ThemeChoice.system : value);
              }}
              className={cn(
                'grid size-11 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground',
                'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                pressed && 'bg-primary text-primary-foreground hover:text-primary-foreground',
              )}
            >
              <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
