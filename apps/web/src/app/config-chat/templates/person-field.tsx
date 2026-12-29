import { X } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { found, listOf, personLabel } from './template-model';
import { TemplateCopy as Copy } from './template-copy';
import type { Field } from './template-types';
import type { ClientOption } from './templates-api';

const SHOWN = 6;

interface PersonFieldProps {
  field: Field;
  value: string;
  people: readonly ClientOption[];
  onChange: (value: string) => void;
}

/** H-291: who it is about. One person, or several when the field takes more. */
export function PersonField({ field, value, people, onChange }: Readonly<PersonFieldProps>) {
  const { max = 1 } = field;
  const ids = listOf(value);
  const chosen = people.filter((one) => ids.includes(one.id));
  const others = people.filter((one) => !ids.includes(one.id));
  return (
    <div className="grid gap-2">
      {chosen.length > 0 && (
        <p className="text-sm font-medium">{max > 1 ? Copy.picked : field.label}</p>
      )}
      <ul className="grid gap-1 empty:hidden">
        {chosen.map((one) => (
          <Chosen
            key={one.id}
            label={personLabel(one)}
            onRemove={() => {
              onChange(ids.filter((id) => id !== one.id).join(','));
            }}
          />
        ))}
      </ul>
      {ids.length < max && (
        <Finder
          label={field.label}
          people={others}
          onPick={(id) => {
            onChange([...ids, id].join(','));
          }}
        />
      )}
    </div>
  );
}

interface FinderProps {
  label: string;
  people: readonly ClientOption[];
  onPick: (id: string) => void;
}

function Finder({ label, people, onPick }: Readonly<FinderProps>) {
  const id = useId();
  const [search, setSearch] = useState('');
  const matching = found(search, people);
  const none = people.length === 0 ? Copy.noPeople : Copy.noPerson;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="search"
        placeholder={Copy.findPerson}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
      />
      <ul className="grid gap-1 empty:hidden">
        {matching.slice(0, SHOWN).map((one) => (
          <li key={one.id}>
            <PersonButton
              label={personLabel(one)}
              onPick={() => {
                setSearch('');
                onPick(one.id);
              }}
            />
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {matching.length === 0 && none}
        {matching.length > SHOWN && Copy.morePeople}
      </p>
    </div>
  );
}

function PersonButton({ label, onPick }: Readonly<{ label: string; onPick: () => void }>) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-auto min-h-11 w-full justify-start text-left whitespace-normal"
      onClick={onPick}
    >
      {label}
    </Button>
  );
}

function Chosen({ label, onRemove }: Readonly<{ label: string; onRemove: () => void }>) {
  return (
    <li className="flex min-h-11 items-center gap-2 rounded-lg bg-jade-soft pl-3 font-medium text-jade-ink">
      <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="bg-transparent"
        aria-label={Copy.removePerson(label)}
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </li>
  );
}
