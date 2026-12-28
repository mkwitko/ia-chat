import { documentDigits, maskDocument } from '@/lib/document-mask';
import { MaskedField } from '../setup/fields';
import type { ProposedChange } from './config-chat-api';
import { ConfigChatCopy as Copy } from './config-chat-copy';

// H-289: a charge needs the client's CPF. It is typed in the card and goes straight to "Aplicar":
// never part of the conversation, so the model never sees it.

const CHARGE = 'charge_add';
const CPF_LENGTH = 11;

/** What was typed for each client, by contact id. */
export type Documents = Readonly<Record<string, string>>;

const isCharge = ({ change }: ProposedChange) => change.kind === CHARGE;
const contactOf = ({ change }: ProposedChange) => String(change.contactId);

/** The change as "Aplicar" sends it. */
export const withDocument = (one: ProposedChange, documents: Documents): Record<string, unknown> =>
  isCharge(one)
    ? { ...one.change, patientDocument: documentDigits(documents[contactOf(one)] ?? '') }
    : one.change;

/** A whole CPF, or a CNPJ (longer). */
export const lacksDocument = ({ kind, patientDocument }: Record<string, unknown>): boolean =>
  kind === CHARGE && String(patientDocument).length < CPF_LENGTH;

interface DocumentFieldsProps {
  changes: readonly ProposedChange[];
  documents: Documents;
  onChange: (next: Documents) => void;
}

export function DocumentFields({ changes, documents, onChange }: Readonly<DocumentFieldsProps>) {
  const charges = new Map(changes.filter(isCharge).map((one) => [contactOf(one), one.title]));
  return [...charges].map(([contactId, title]) => (
    <MaskedField
      key={contactId}
      id={`chat-cpf-${contactId}`}
      label={charges.size > 1 ? `${Copy.documentLabel} (${title})` : Copy.documentLabel}
      hint={Copy.documentHint}
      inputMode="numeric"
      mask={maskDocument}
      value={documents[contactId] ?? ''}
      onChange={(typed) => {
        onChange({ ...documents, [contactId]: typed });
      }}
    />
  ));
}
