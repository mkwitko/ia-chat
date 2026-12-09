import { useState } from 'react';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { notifyError } from '@/lib/notify';
import { FormActions } from '../setup/fields';
import { useGrantCourtesy, type ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

const PLANS = ['essencial', 'agenda', 'pro', 'clinica'];
const FEE_WAIVED = 'waived';
const FEE_PAID = 'paid';
const SELECT_CLASS = 'h-10 rounded-md border bg-background px-3 text-sm';

/** Opens a client by hand while Asaas is not live: plan, setup fee waived or received outside. */
export function CourtesyPanel({ client }: Readonly<{ client: ClientRow }>) {
  return (
    <section className="grid gap-4 rounded-xl bg-card p-4 shadow-card">
      <h2 className="text-lg">{Copy.courtesy.heading(client.name)}</h2>
      <p className="text-sm text-muted-foreground">{Copy.courtesy.hint}</p>
      <CourtesyForm client={client} />
    </section>
  );
}

interface SelectProps {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

function Select({ id, label, value, options, onChange }: Readonly<SelectProps>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className={SELECT_CLASS}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const PLAN_OPTIONS = PLANS.map((id) => ({ value: id, label: id }));
const FEE_OPTIONS = [
  { value: FEE_WAIVED, label: Copy.courtesy.waived },
  { value: FEE_PAID, label: Copy.courtesy.paid },
];

function CourtesyForm({ client }: Readonly<{ client: ClientRow }>) {
  const [plan, setPlan] = useState(PLANS.includes(client.plan) ? client.plan : PLANS[0]);
  const [setupFee, setSetupFee] = useState(FEE_WAIVED);
  const grant = useGrantCourtesy();
  const callbacks = {
    onSuccess: () => toast.success(Copy.courtesy.done),
    onError: () => notifyError(Copy.courtesy.failed),
  };
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        grant.mutate({ tenantId: client.id, plan: plan ?? '', setupFee }, callbacks);
      }}
    >
      <Select
        id="courtesy-plan"
        label={Copy.courtesy.plan}
        value={plan ?? ''}
        options={PLAN_OPTIONS}
        onChange={setPlan}
      />
      <Select
        id="courtesy-fee"
        label={Copy.courtesy.fee}
        value={setupFee}
        options={FEE_OPTIONS}
        onChange={setSetupFee}
      />
      <FormActions pending={grant.isPending} saveLabel={Copy.courtesy.submit} />
    </form>
  );
}
