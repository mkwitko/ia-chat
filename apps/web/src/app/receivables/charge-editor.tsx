import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { ActionBar } from '@/components/ui/action-bar';
import { documentDigits, maskDocument } from '@/lib/document-mask';
import { centsToInput, maskReais, parseReais } from '@/lib/money';
import { notifyError } from '@/lib/notify';
import { Route } from '@/routes';
import { customerName } from '../customers/customer-format';
import { useCustomer } from '../customers/customers-api';
import { EditorScreen } from '../screens/editor-screen';
import { MaskedField, TextField } from '../setup/fields';
import { useServices, type Service } from '../setup/setup-api';
import { copyChargeMessage } from './charge-message';
import {
  AccountStatus,
  useCreateCharge,
  usePayments,
  type ChargeInput,
  type ChargeItem,
} from './receivables-api';
import { ReceivablesCopy as Copy } from './receivables-copy';
import { ChargeParam, defaultDueDate } from './receivables-model';

const BACK = { to: Route.clinicReceivables, label: Copy.chargeBack };
const EMPTY = '';
const MAX_DESCRIPTION = 200;

/** One screen, one task (H-210): value, description, due date and the client's CPF, then the link. */
export function ChargeEditor() {
  const [params] = useSearchParams();
  const contactId = params.get(ChargeParam.contact) ?? EMPTY;
  const customer = useCustomer(contactId);
  const service = useServices().data?.services.find(
    (item) => item.id === params.get(ChargeParam.service),
  );
  const payments = usePayments().data;
  const ready = payments?.status === AccountStatus.approved;
  return (
    <EditorScreen
      title={Copy.chargeTitle}
      {...(customer.data ? { intro: Copy.chargeFor(customerName(customer.data)) } : {})}
      back={BACK}
    >
      {payments && !ready && <p className="text-muted-foreground">{Copy.notReady}</p>}
      {ready && (
        <ChargeForm
          key={service?.id ?? EMPTY}
          contactId={contactId}
          appointmentId={params.get(ChargeParam.appointment) ?? undefined}
          service={service}
        />
      )}
    </EditorScreen>
  );
}

interface FormProps {
  contactId: string;
  appointmentId: string | undefined;
  service: Service | undefined;
}

/** The typed values, and the API body once they are complete. */
function useChargeDraft({ contactId, appointmentId, service }: FormProps) {
  const [amount, setAmount] = useState(service ? centsToInput(service.priceCents) : EMPTY);
  const [description, setDescription] = useState(service?.name ?? EMPTY);
  const [dueDate, setDueDate] = useState(defaultDueDate());
  const [cpf, setCpf] = useState(EMPTY);
  const cents = parseReais(amount);
  const complete = Boolean(cents) && description.trim() !== EMPTY && documentDigits(cpf) !== EMPTY;
  const body: ChargeInput | null =
    complete && cents
      ? {
          contactId,
          appointmentId,
          amountCents: cents,
          description: description.trim(),
          dueDate,
          patientDocument: documentDigits(cpf),
        }
      : null;
  return { amount, setAmount, description, setDescription, dueDate, setDueDate, cpf, setCpf, body };
}

function ChargeForm(props: Readonly<FormProps>) {
  const draft = useChargeDraft(props);
  const [created, setCreated] = useState<ChargeItem | null>(null);
  const create = useCreateCharge();
  if (created) return <ChargeReady charge={created} />;
  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft.body) return;
        create.mutate(draft.body, {
          onSuccess: setCreated,
          onError: () => {
            notifyError(Copy.chargeFailed);
          },
        });
      }}
    >
      <ChargeFields draft={draft} />
      <ActionBar
        start={
          <Button asChild variant="ghost" size="lg">
            <Link to={BACK.to}>{Copy.chargeBack}</Link>
          </Button>
        }
        end={
          <Button type="submit" size="lg" disabled={!draft.body} pending={create.isPending}>
            {Copy.createCharge}
          </Button>
        }
      />
    </form>
  );
}

function ChargeFields({ draft }: Readonly<{ draft: ReturnType<typeof useChargeDraft> }>) {
  return (
    <>
      <MaskedField
        id="chg-amount"
        label={Copy.amount}
        inputMode="numeric"
        mask={maskReais}
        value={draft.amount}
        onChange={draft.setAmount}
      />
      <TextField
        id="chg-desc"
        label={Copy.description}
        value={draft.description}
        onChange={draft.setDescription}
        maxLength={MAX_DESCRIPTION}
      />
      <TextField
        id="chg-due"
        label={Copy.dueDate}
        type="date"
        value={draft.dueDate}
        onChange={draft.setDueDate}
      />
      <MaskedField
        id="chg-cpf"
        label={Copy.patientDocument}
        hint={Copy.patientDocumentHint}
        inputMode="numeric"
        mask={maskDocument}
        value={draft.cpf}
        onChange={draft.setCpf}
      />
    </>
  );
}

function ChargeReady({ charge }: Readonly<{ charge: ChargeItem }>) {
  return (
    <div className="grid gap-4">
      <h2 className="text-lg">{Copy.chargeReady}</h2>
      <p className="text-muted-foreground">{Copy.chargeReadyHint}</p>
      <p className="rounded-xl bg-muted/50 p-4 text-sm break-words">
        {Copy.message(charge.description, charge.invoiceUrl)}
      </p>
      <Button size="lg" onClick={() => void copyChargeMessage(charge)}>
        {Copy.copy}
      </Button>
    </div>
  );
}
