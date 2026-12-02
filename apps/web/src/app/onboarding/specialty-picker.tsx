import {
  Activity,
  Apple,
  Bone,
  Brain,
  BriefcaseMedical,
  Scissors,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { notifySaveError } from '../setup/feedback';
import { useChooseSpecialty, type OnboardingView } from './onboarding-api';
import { OnboardingCopy as Copy } from './onboarding-copy';

const CHIP =
  'flex min-h-24 cursor-pointer flex-col items-start justify-between gap-3 rounded-xl border border-line-strong bg-card p-4 text-base font-medium transition-colors hover:border-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-wait';

// A drawing per area (owner, 02/12/2026: the setup looked bare); unknown areas get the generic one.
const ICONS: Record<string, LucideIcon> = {
  quiropraxia: Bone,
  fisioterapia: Activity,
  psicologia: Brain,
  nutricao: Apple,
  'salao-de-beleza': Scissors,
};

/** The business area as large chips; a tap saves it and links the right policy (spec 11). */
export function SpecialtyPicker({ view }: Readonly<{ view: OnboardingView }>) {
  const choose = useChooseSpecialty();
  return (
    <fieldset className="grid gap-3">
      {/* The screen title asks the question; the legend names the group for screen readers. */}
      <legend className="sr-only">{Copy.specialtyLabel}</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {view.specialties.map((option) => {
          const checked = view.specialty === option.specialty;
          const Icon = ICONS[option.specialty] ?? BriefcaseMedical;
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
