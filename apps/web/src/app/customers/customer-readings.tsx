import { ScanText } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { CardList, Note, Section } from '../screens/section';
import { isoDayLabel } from './customer-packages';
import {
  IdField,
  useDecideReading,
  useReadings,
  type DocumentReading,
  type IdFields,
} from './readings-api';
import { ReadingsCopy as Copy } from './readings-copy';

const FIELDS = Object.values(IdField);
const CPF = /^(\d{3})(\d{3})(\d{3})(\d{2})$/;
const formatCpf = (digits: string) => digits.replace(CPF, '$1.$2.$3-$4');

/** How each field reads on screen: CPF with dots, the date as dd/mm/aaaa. */
function shown(field: IdField, value: string): string {
  if (field === IdField.cpf) return formatCpf(value);
  if (field === IdField.birthDate) return isoDayLabel(value);
  return value;
}

/** H-53: suggestions read from the client's document images; nothing changes without a tap. */
export function ReadingsSection({ customerId }: Readonly<{ customerId: string }>) {
  const readings = useReadings(customerId);
  const documents = readings.data?.documents ?? [];
  if (documents.length === 0) return null;
  return (
    <Section icon={ScanText} title={Copy.documentsHeading}>
      <Note>{Copy.documentsIntro}</Note>
      <CardList>
        {documents.map((reading) => (
          <DocumentRow key={reading.id} customerId={customerId} reading={reading} />
        ))}
      </CardList>
    </Section>
  );
}

const readable = (fields: IdFields) => FIELDS.filter((field) => fields[field] !== null);

function useDocumentChoice(customerId: string, reading: DocumentReading) {
  const decide = useDecideReading(customerId);
  const [chosen, setChosen] = useState<IdField[]>(readable(reading.fields));
  const send = (accept: IdField[]) => {
    decide.mutate(
      { id: reading.id, accept },
      { onSuccess: () => toast.success(Copy.saved), onError: () => notifyError(Copy.failed) },
    );
  };
  const toggle = (field: IdField, on: boolean) => {
    setChosen(on ? [...chosen, field] : chosen.filter((item) => item !== field));
  };
  return { decide, chosen, send, toggle };
}

function DocumentRow({
  customerId,
  reading,
}: Readonly<{ customerId: string; reading: DocumentReading }>) {
  const { decide, chosen, send, toggle } = useDocumentChoice(customerId, reading);
  return (
    <li className="grid gap-3 px-4 py-3">
      {readable(reading.fields).map((field) => (
        <FieldChoice
          key={field}
          field={field}
          reading={reading}
          checked={chosen.includes(field)}
          onChange={(on) => {
            toggle(field, on);
          }}
        />
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={decide.isPending || chosen.length === 0}
          onClick={() => {
            send(chosen);
          }}
        >
          {Copy.accept}
        </Button>
        <Button
          variant="outline"
          pending={decide.isPending}
          onClick={() => {
            send([]);
          }}
        >
          {Copy.dismiss}
        </Button>
      </div>
    </li>
  );
}

interface ChoiceProps {
  field: IdField;
  reading: DocumentReading;
  checked: boolean;
  onChange: (on: boolean) => void;
}

function FieldChoice({ field, reading, checked, onChange }: Readonly<ChoiceProps>) {
  const value = reading.fields[field] ?? '';
  const current = reading.current[field];
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-primary"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <span className="grid">
        <span className="text-sm text-muted-foreground">{Copy.fields[field]}</span>
        <span className="font-medium">{shown(field, value)}</span>
        <span className="text-sm text-muted-foreground">
          {current ? Copy.current(shown(field, current)) : Copy.empty}
        </span>
      </span>
    </label>
  );
}
