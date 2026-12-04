import { tool } from 'ai';
import * as z from 'zod';
import { BOOKING_LINK_KEY } from '../src/agent/facts.ts';
import { BOOKING_LINK_INSTRUCTION, BOOKING_LINK_TOOL_TEXT } from '../src/agent/rules.ts';

// H-83: enviar_link_agendamento in the battery, with a fixed, fictitious link. The reply may
// carry only this booking link (the output check refuses any other).

export const EVAL_BOOKING_LINK = 'https://app.example/agendar#bateria.link-ficticio';

export const bookingLinkReply = () => ({
  [BOOKING_LINK_KEY]: EVAL_BOOKING_LINK,
  instrucao: BOOKING_LINK_INSTRUCTION,
});

export const bookingLinkTool = (execute: (input: object) => Promise<object>) =>
  tool({ description: BOOKING_LINK_TOOL_TEXT, inputSchema: z.object({}), execute });
