import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NO_FILTERS, type LogFilters } from './logs-api';
import { LogsCopy as Copy, TYPE_LABELS } from './logs-copy';
import type { ClientRow } from './operator-api';
import { Select } from './operator-select';

const ALL = '';
const TYPE_OPTIONS = [
  { value: ALL, label: Copy.filters.allTypes },
  ...Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label })),
];

const clientOptionsOf = (clients: ClientRow[]) => [
  { value: ALL, label: Copy.filters.allClients },
  ...clients.map((c) => ({ value: c.id, label: c.name })),
];

interface Props {
  clients: ClientRow[];
  value: LogFilters;
  onChange: (next: LogFilters) => void;
}

/** Cliente, tipo de ação e período: one field per line on a phone, one row on a wide screen. */
export function LogFiltersBar({ clients, value, onChange }: Readonly<Props>) {
  const set = (patch: Partial<LogFilters>) => {
    onChange({ ...value, ...patch });
  };
  const active = JSON.stringify(value) !== JSON.stringify(NO_FILTERS);
  return (
    <form
      aria-label={Copy.filters.heading}
      className="grid gap-4 rounded-2xl bg-card p-4 shadow-card md:p-5 xl:grid-cols-4"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <Select
        id="logs-client"
        label={Copy.filters.client}
        value={value.tenantId}
        options={clientOptionsOf(clients)}
        onChange={(tenantId) => {
          set({ tenantId });
        }}
      />
      <TypeField
        value={value.type}
        onChange={(type) => {
          set({ type });
        }}
      />
      <DayRange value={value} onChange={onChange} />
      {active && (
        <ClearButton
          onClear={() => {
            onChange(NO_FILTERS);
          }}
        />
      )}
    </form>
  );
}

interface DayProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}

function DayField({ id, label, value, onChange }: Readonly<DayProps>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="date"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}

/** The period: two day fields, "De" and "Até". */
function DayRange({ value, onChange }: Readonly<Pick<Props, 'value' | 'onChange'>>) {
  return (
    <>
      <DayField
        id="logs-from"
        label={Copy.filters.from}
        value={value.from}
        onChange={(from) => {
          onChange({ ...value, from });
        }}
      />
      <DayField
        id="logs-to"
        label={Copy.filters.to}
        value={value.to}
        onChange={(to) => {
          onChange({ ...value, to });
        }}
      />
    </>
  );
}

const TypeField = ({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (v: string) => void }>) => (
  <Select
    id="logs-type"
    label={Copy.filters.type}
    value={value}
    options={TYPE_OPTIONS}
    onChange={onChange}
  />
);

const ClearButton = ({ onClear }: Readonly<{ onClear: () => void }>) => (
  <Button type="button" variant="ghost" className="w-fit" onClick={onClear}>
    {Copy.filters.clear}
  </Button>
);
