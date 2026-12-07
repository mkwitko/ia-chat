import { findService } from '@app/agent';
import { parseBusinessProfile, sessionChargeCode, type PixReceiver } from '@app/core';
import {
  createSessionCharge,
  SessionChargeStatus,
  turnStillCurrent,
  type NewCharge,
  type Tx,
} from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import { TURN_CHANGED, turnOf } from './turn-guard.ts';
import type { ToolContext } from './tools.ts';

// H-107 (spec 05, "Cobrança de sessão e pacote pela chave Pix"): when the client asks how to pay,
// the tool makes a pending charge for the service or package price and leaves the Pix code in the
// turn's effects, so the code is sent by our code, in a message of its own (like the deposit).
// The model never sees nor writes the code, and never says the payment arrived.

const MAX_NAME = 80;
const WAITING = 'aguardando';
const KIND_SESSION = 'sessao';
const KIND_PACKAGE = 'pacote';
const NO_KEY = 'sem_chave_pix';
const NO_ITEM = 'item_nao_encontrado';
const INSTRUCTION =
  'O código Pix copia e cola vai numa mensagem separada logo depois da sua; não escreva o código. Diga o valor e que o profissional confirma o recebimento depois do pagamento. Nunca diga que o pagamento foi recebido.';
const NO_KEY_INSTRUCTION =
  'Não há chave Pix cadastrada. Diga que o profissional envia a forma de pagamento e chame transferir_para_humano.';
const NO_ITEM_INSTRUCTION =
  'Não achei esse serviço ou pacote com preço. Pergunte qual é, ou diga que o profissional confirma o valor.';

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** The item to charge from what the client asked for: a visible service or a profile package. */
async function itemOf(
  tx: Tx,
  input: { tipo: string; nome?: string | undefined; packagesOn: boolean },
  tenantId: string,
) {
  if (input.tipo === KIND_SESSION) {
    const service = input.nome ? await findService(tx, input.nome) : await onlyService(tx);
    return service?.priceCents
      ? { description: service.name, amountCents: service.priceCents }
      : undefined;
  }
  if (!input.packagesOn) return undefined;
  const { businessProfile } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { businessProfile: true },
  });
  const wanted = plain(input.nome ?? '');
  const options = parseBusinessProfile(businessProfile).packages.filter(
    (item) => item.sessions !== undefined && item.priceCents > 0,
  );
  const found = options.find((item) => plain(item.name).includes(wanted)) ?? undefined;
  return wanted && found?.sessions
    ? { description: found.name, amountCents: found.priceCents, packageSessions: found.sessions }
    : undefined;
}

/** A client who does not name the service is charged the only one the consultório has. */
async function onlyService(tx: Tx) {
  const services = await tx.service.findMany({ where: { active: true, visibleToPatient: true } });
  return services.length === 1 ? services[0] : undefined;
}

/** A charge asked for again while the first still waits is the same charge. */
async function chargeFor(tx: Tx, base: NewCharge) {
  const waiting = await tx.sessionCharge.findFirst({
    where: {
      contactId: base.contactId,
      description: base.description,
      amountCents: base.amountCents,
      status: SessionChargeStatus.pending,
    },
  });
  return waiting ?? createSessionCharge(tx, base);
}

export function chargeTool(context: ToolContext, packagesOn: boolean) {
  const { db, tenantId, contactId, effects } = context;
  return tool({
    description:
      'Envia o Pix para o paciente pagar uma sessão ou um pacote. Use só quando ele perguntar como pagar ou pedir a chave ou o código. tipo: "sessao" ou "pacote"; nome: o serviço ou o pacote que ele citou. O código é enviado pelo sistema, não escreva.',
    inputSchema: z.object({
      tipo: z.enum([KIND_SESSION, KIND_PACKAGE]),
      nome: z.string().max(MAX_NAME).optional(),
    }),
    execute: async (input) =>
      db.withTenant(tenantId, async (tx) => {
        if (!(await turnStillCurrent(tx, turnOf(context)))) return TURN_CHANGED;
        const receiver = await receiverOf(tx, tenantId);
        if (!receiver) return { erro: NO_KEY, instrucao: NO_KEY_INSTRUCTION };
        const item = await itemOf(tx, { ...input, packagesOn }, tenantId);
        if (!item) return { erro: NO_ITEM, instrucao: NO_ITEM_INSTRUCTION };
        const charge = await chargeFor(tx, { tenantId, contactId, ...item });
        effects.pixCode = sessionChargeCode({
          receiver,
          amountCents: charge.amountCents,
          chargeId: charge.id,
        });
        return {
          situacao_cobranca: WAITING,
          descricao: charge.description,
          valor_centavos: charge.amountCents,
          instrucao: INSTRUCTION,
        };
      }),
  });
}

async function receiverOf(tx: Tx, tenantId: string): Promise<PixReceiver | undefined> {
  const settings = await tx.depositSettings.findUnique({ where: { tenantId } });
  return settings
    ? { key: settings.pixKey, receiverName: settings.receiverName, city: settings.city }
    : undefined;
}
