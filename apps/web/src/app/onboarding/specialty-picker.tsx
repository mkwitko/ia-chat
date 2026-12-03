import { cn } from '@/lib/utils';
import { areaIcon } from './area-icons';
import { notifySaveError } from '../setup/feedback';
import { useChooseSpecialty, type OnboardingView } from './onboarding-api';
import { OnboardingCopy as Copy } from './onboarding-copy';

const CHIP =
  'flex min-h-24 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl text-center border border-line-strong bg-card p-4 text-base font-medium transition-colors hover:border-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-wait';

/** The business area as large chips; a tap saves it and links the right policy (spec 11). */
export function SpecialtyPicker({ view }: Readonly<{ view: OnboardingView }>) {
  const choose = useChooseSpecialty();
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 font-semibold">{Copy.mainArea}</legend>
      <p className="text-sm text-muted-foreground">{Copy.mainAreaHint}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {view.specialties.map((option) => {
          const checked = view.specialty === option.specialty;
          const Icon = areaIcon(option.specialty);
          return (
            <label
              key={option.specialty}
              className={cn(CHIP, checked && 'border-primary bg-jade-soft/40 ring-1 ring-primary')}
            >
              <input
                type="radio"
                name="onboarding-specialty"
                className="sr-only"
                checked={checked}
                disabled={choose.isPending}
                onChange={() => {
                  choose.mutate(option.specialty, { onError: notifySaveError });
                }}
              />
              <span className="grid size-10 place-items-center rounded-full bg-jade-soft text-jade-ink">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
