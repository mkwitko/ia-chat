import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { ThemeChoice, useThemeChoice } from '@/lib/theme';

export const ThemeCopy = defineMessages({
  [Locale.ptBR]: {
    label: 'Aparência',
    [ThemeChoice.system]: 'Sistema',
    [ThemeChoice.light]: 'Claro',
    [ThemeChoice.dark]: 'Escuro',
  },
  [Locale.enUS]: {},
});

const OPTIONS: readonly { value: ThemeChoice; icon: LucideIcon }[] = [
  { value: ThemeChoice.system, icon: Monitor },
  { value: ThemeChoice.light, icon: Sun },
  { value: ThemeChoice.dark, icon: Moon },
];

/** "Aparência: Sistema / Claro / Escuro", a segmented radio group (Mais and the sidebar footer). */
export function ThemeToggle({ className }: Readonly<{ className?: string }>) {
  const { choice, choose } = useThemeChoice();
  const name = useId();
  return (
    <fieldset className={cn('@container grid min-w-0 gap-2', className)}>
      <legend className="mb-2 text-xs font-medium text-muted-foreground">{ThemeCopy.label}</legend>
      <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-1 rounded-lg border bg-muted p-1">
        {OPTIONS.map(({ value, icon: Icon }) => (
          <label
            key={value}
            className={cn(
              'flex min-h-11 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-md px-1 text-xs font-medium text-muted-foreground transition-colors',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring',
              choice === value && 'bg-card text-foreground shadow-card',
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={choice === value}
              onChange={() => {
                choose(value);
              }}
            />
            <Icon className="hidden size-3.5 shrink-0 @min-[16rem]:block" aria-hidden="true" />
            <span className="min-w-0 truncate">{ThemeCopy[value]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
