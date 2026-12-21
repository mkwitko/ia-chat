import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ExceptionsCopy as Copy } from './exceptions-copy';

const NO_DATE = '';

export function RemoveButton({ label, onClick }: Readonly<{ label: string; onClick: () => void }>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="text-muted-foreground hover:text-danger"
      aria-label={label}
      title={Copy.remove}
      onClick={onClick}
    >
      <Trash2 aria-hidden="true" />
    </Button>
  );
}

export function AddDate({ onAdd }: Readonly<{ onAdd: (date: string) => void }>) {
  const [date, setDate] = useState(NO_DATE);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="date"
        aria-label={Copy.dateLabel}
        value={date}
        className="w-44"
        onChange={(event) => {
          setDate(event.target.value);
        }}
      />
      <Button
        type="button"
        variant="secondary"
        disabled={!date}
        onClick={() => {
          onAdd(date);
          setDate(NO_DATE);
        }}
      >
        {Copy.save}
      </Button>
    </div>
  );
}

const DEFAULT_START = '09:00';
const DEFAULT_END = '12:00';

interface Hours {
  date: string;
  windows: { start: string; end: string }[];
}

export function AddHours({ onAdd }: Readonly<{ onAdd: (hours: Hours) => void }>) {
  const [date, setDate] = useState(NO_DATE);
  const [range, setRange] = useState({ start: DEFAULT_START, end: DEFAULT_END });
  const valid = date !== NO_DATE && range.start < range.end;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="date"
        aria-label={Copy.dateLabel}
        value={date}
        className="w-44"
        onChange={(event) => {
          setDate(event.target.value);
        }}
      />
      <TimeRange range={range} onChange={setRange} />
      <Button
        type="button"
        variant="secondary"
        disabled={!valid}
        onClick={() => {
          onAdd({ date, windows: [range] });
          setDate(NO_DATE);
        }}
      >
        {Copy.save}
      </Button>
      {date !== NO_DATE && range.start >= range.end && (
        <p className="text-sm text-danger">{Copy.invalid}</p>
      )}
    </div>
  );
}

interface Range {
  start: string;
  end: string;
}

function TimeRange({
  range,
  onChange,
}: Readonly<{ range: Range; onChange: (range: Range) => void }>) {
  return (
    <>
      <span className="text-sm text-muted-foreground">{Copy.from}</span>
      <Input
        type="time"
        aria-label={Copy.from}
        value={range.start}
        className="w-32"
        onChange={(event) => {
          onChange({ ...range, start: event.target.value });
        }}
      />
      <span className="text-sm text-muted-foreground">{Copy.to}</span>
      <Input
        type="time"
        aria-label={Copy.to}
        value={range.end}
        className="w-32"
        onChange={(event) => {
          onChange({ ...range, end: event.target.value });
        }}
      />
    </>
  );
}
