import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { ChoiceList } from '../assistant/choice-list';
import { feedback } from '../setup/feedback';
import { AmountFields } from './deposit-amount-fields';
import { ReceiverFields, RequiredFields } from './deposit-receiver-fields';
import { PrepaymentMode, useSaveDepositSettings, type DepositSettingsView } from './deposits-api';
import { DepositsCopy as Copy } from './deposits-copy';
import { initialForm, toBody, type SetForm } from './prepayment-model';

// H-85: one screen, top to bottom: whether to charge ahead, how much, whether the slot waits
// for the money, the methods and where the money goes. Each part shows only when it applies.

const UNPROCESSABLE = 422;

const MODES = [
  { value: PrepaymentMode.none, label: Copy.modeNone, body: Copy.modeNoneBody },
  { value: PrepaymentMode.deposit, label: Copy.modeDeposit, body: Copy.modeDepositBody },
  { value: PrepaymentMode.full, label: Copy.modeFull, body: Copy.modeFullBody },
] as const;

function useDepositForm(view: DepositSettingsView) {
  const save = useSaveDepositSettings();
  const [form, setFormState] = useState(() => initialForm(view));
  const setForm: SetForm = (change) => {
    setFormState((current) => ({ ...current, ...change }));
  };
  const submit = () => {
    const body = toBody(form);
    if (typeof body === 'string') {
      notifyError(Copy[body]);
      return;
    }
    save.mutate(body, {
      onSuccess: feedback.onSuccess,
      onError: (error) => {
        if (error instanceof ApiError && error.status === UNPROCESSABLE)
          notifyError(Copy.invalidKey);
        else feedback.onError(error);
      },
    });
  };
  return { save, form, setForm, setFormState, submit };
}

export function DepositSettingsForm({ view }: Readonly<{ view: DepositSettingsView }>) {
  const { save, form, setForm, setFormState, submit } = useDepositForm(view);
  const charging = form.mode !== PrepaymentMode.none;
  return (
    <form
      className="grid gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ChoiceList
        name="prepayment-mode"
        legend={Copy.modeLegend}
        choices={MODES}
        value={form.mode}
        onChange={(mode) => {
          setForm({ mode });
        }}
      />
      {form.mode === PrepaymentMode.deposit && (
        <AmountFields view={view} form={form} setFormState={setFormState} />
      )}
      {charging && <RequiredFields form={form} setForm={setForm} />}
      {charging && <ReceiverFields view={view} form={form} setForm={setForm} />}
      <Button type="submit" className="justify-self-start" pending={save.isPending}>
        {Copy.save}
      </Button>
    </form>
  );
}
