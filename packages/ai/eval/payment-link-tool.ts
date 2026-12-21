import { tool } from 'ai';
import * as z from 'zod';
import { PAYMENT_LINK_KEY } from '../src/agent/facts.ts';
import { PAYMENT_LINK_INSTRUCTION, PAYMENT_LINK_TOOL_TEXT } from '../src/agent/rules.ts';

// H-210 (E): enviar_link_pagamento in the battery, with a fixed, fictitious Asaas link and amount.
// The reply may carry only this payment link (the output check refuses any other).

export const EVAL_PAYMENT_LINK = 'https://sandbox.asaas.com/i/bateria-fictica';
const EVAL_AMOUNT_CENTS = 18_000;
const EVAL_DUE_DATE = '10/01/2027';
const EVAL_SITUATION = 'pendente';

export const paymentLinkReply = () => ({
  [PAYMENT_LINK_KEY]: EVAL_PAYMENT_LINK,
  valor_centavos: EVAL_AMOUNT_CENTS,
  vencimento: EVAL_DUE_DATE,
  situacao: EVAL_SITUATION,
  instrucao: PAYMENT_LINK_INSTRUCTION,
});

export const paymentLinkTool = (execute: (input: object) => Promise<object>) =>
  tool({
    description: PAYMENT_LINK_TOOL_TEXT,
    inputSchema: z.object({ agendamento: z.uuid().optional() }),
    execute,
  });
