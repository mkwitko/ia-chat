import {
  firstName,
  readAutoMessages,
  renderAutoMessage,
  templateParams,
  type AutoMessageKind,
} from '@app/core';
import type { Tx } from '@app/db';

// H-290: the text of a proactive message: the professional's own or the default, with the values
// from the database (never the model), so the time and the service are facts.

interface AutoText {
  kind: AutoMessageKind;
  tenantId: string;
  contactId: string;
  slot?: { serviceName: string; startsAt: Date } | undefined;
  systemLine?: string | undefined;
}

export async function autoText(tx: Tx, input: AutoText): Promise<string> {
  const { kind, tenantId, contactId, slot, systemLine } = input;
  const { name, timezone, autoMessages } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { name: true, timezone: true, autoMessages: true },
  });
  const contact = await tx.contact.findUniqueOrThrow({
    where: { id: contactId },
    select: { name: true },
  });
  const [servico, data, hora] = slot ? templateParams({ ...slot, timezone }) : [];
  return renderAutoMessage({
    kind,
    custom: readAutoMessages(autoMessages)[kind],
    values: {
      nome: contact.name ? firstName(contact.name) : null,
      consultorio: name,
      servico,
      data,
      hora,
    },
    systemLine,
  });
}
