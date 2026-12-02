import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useProfilePatch } from '../profile/profile-api';
import { notifySaveError } from '../setup/feedback';
import { AreaField, TextField } from '../setup/fields';
import { AreaExtras } from './area-extras';
import type { OnboardingView } from './onboarding-api';
import { OnboardingCopy as Copy } from './onboarding-copy';

// H-68 (owner, 02/12/2026): besides the main area, other areas picked or typed and a few words
// about the work. Both go to the business profile and from there to the assistant's prompt.

// The "Outra área" template key (core TemplateId.outra): the owner names the area.
const OTHER_AREA = 'outra';
const MAX_AREAS = 10;
const MAX_AREA = 120;
const MAX_ABOUT = 600;
const CHIP =
  'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors';
const SAVE = { onError: notifySaveError };

export function AreaDetails({
  view,
  withAbout = true,
  withExtras = false,
}: Readonly<{ view: OnboardingView; withAbout?: boolean; withExtras?: boolean }>) {
  const { profile, patch } = useProfilePatch();
  if (!profile.data) return null;
  const areas = profile.data.profile.areas ?? [];
  const setAreas = (next: string[]) => {
    patch({ areas: next.slice(0, MAX_AREAS) }, SAVE);
  };
  return (
    <div className="grid gap-6 border-t pt-6">
      {view.specialty === OTHER_AREA && (
        <MainAreaName
          initial={profile.data.profile.mainArea ?? ''}
          onSave={(mainArea) => {
            patch({ mainArea: mainArea.trim() || undefined }, SAVE);
          }}
        />
      )}
      <OtherAreas view={view} areas={areas} onChange={setAreas} />
      {withAbout && (
        <About
          initial={profile.data.profile.description ?? ''}
          onSave={(description) => {
            patch({ description: description.trim() || undefined }, SAVE);
          }}
        />
      )}
      {withExtras && <AreaExtras />}
    </div>
  );
}

interface OtherProps {
  view: OnboardingView;
  areas: string[];
  onChange: (areas: string[]) => void;
}

const ON = 'border-primary bg-primary text-primary-foreground';
const OFF = 'border-line-strong bg-card hover:border-primary';

function OtherAreas({ view, areas, onChange }: Readonly<OtherProps>) {
  const toggle = (label: string) => {
    onChange(areas.includes(label) ? areas.filter((area) => area !== label) : [...areas, label]);
  };
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 font-semibold">{Copy.otherAreas}</legend>
      <p className="text-sm text-muted-foreground">{Copy.otherAreasHint}</p>
      <AreaChips view={view} areas={areas} onToggle={toggle} />
      <AddArea
        full={areas.length >= MAX_AREAS}
        onAdd={(area) => {
          if (!areas.includes(area)) onChange([...areas, area]);
        }}
      />
    </fieldset>
  );
}

interface ChipsProps {
  view: OnboardingView;
  areas: string[];
  onToggle: (area: string) => void;
}

/** The other known areas to tap, then the typed ones (tap again to take one out). */
function AreaChips({ view, areas, onToggle }: Readonly<ChipsProps>) {
  const known = view.specialties
    .filter((option) => option.specialty !== view.specialty && option.specialty !== OTHER_AREA)
    .map((option) => option.label);
  const custom = areas.filter((area) => !known.includes(area));
  return (
    <div className="flex flex-wrap gap-2">
      {known.map((label) => {
        const on = areas.includes(label);
        return (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            className={cn(CHIP, on ? ON : OFF)}
            onClick={() => {
              onToggle(label);
            }}
          >
            {label}
          </button>
        );
      })}
      {custom.map((area) => (
        <button
          key={area}
          type="button"
          aria-label={Copy.removeArea(area)}
          className={cn(CHIP, ON)}
          onClick={() => {
            onToggle(area);
          }}
        >
          {area}
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

function AddArea({ full, onAdd }: Readonly<{ full: boolean; onAdd: (area: string) => void }>) {
  const [typed, setTyped] = useState('');
  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const area = typed.trim();
        if (area) onAdd(area);
        setTyped('');
      }}
    >
      <Input
        value={typed}
        maxLength={MAX_AREA}
        placeholder={Copy.otherAreaPlaceholder}
        aria-label={Copy.otherAreas}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
      />
      <Button type="submit" variant="outline" disabled={!typed.trim() || full}>
        <Plus aria-hidden="true" />
        {Copy.addArea}
      </Button>
    </form>
  );
}

function About({ initial, onSave }: Readonly<{ initial: string; onSave: (text: string) => void }>) {
  const [text, setText] = useState(initial);
  return (
    <div
      onBlur={() => {
        if (text !== initial) onSave(text);
      }}
    >
      <AreaField
        id="onboarding-about"
        label={Copy.about}
        hint={Copy.aboutHint}
        placeholder={Copy.aboutPlaceholder}
        value={text}
        onChange={setText}
        maxLength={MAX_ABOUT}
        rows={4}
      />
    </div>
  );
}

function MainAreaName({
  initial,
  onSave,
}: Readonly<{ initial: string; onSave: (name: string) => void }>) {
  const [name, setName] = useState(initial);
  return (
    <div
      onBlur={() => {
        if (name !== initial) onSave(name);
      }}
    >
      <TextField
        id="onboarding-main-area"
        label={Copy.mainAreaName}
        placeholder={Copy.mainAreaNamePlaceholder}
        value={name}
        onChange={setName}
        maxLength={MAX_AREA}
      />
    </div>
  );
}
