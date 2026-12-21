import { BOOKING_LINK_INSTRUCTION, BOOKING_LINK_KEY, BOOKING_LINK_TOOL_TEXT } from '@app/ai';
import { AgendaToolName } from '@app/agent';
import { bookingUrl } from '@app/core';
import { bookingLinkFor, turnStillCurrent } from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import type { ToolContext } from './tools.ts';
import { TURN_CHANGED, turnOf } from './turn-guard.ts';

// H-83: when the client wants more times or none of the offered ones fits, the assistant sends
// the client's personal booking link. The URL comes only from this result; the output check
// refuses any other booking link and the turn adds this one if the reply left it out.

export interface BookingLinkConfig {
  webOrigin: string;
  /** META_TOKEN_KEY: lets the live link be sent again instead of a new one each time. */
  key: string | undefined;
}

export function bookingLinkTool(context: ToolContext, config: BookingLinkConfig) {
  const { db, tenantId, contactId, now, effects } = context;
  return tool({
    description: BOOKING_LINK_TOOL_TEXT,
    inputSchema: z.object({}),
    execute: async () => {
      // H-125: an effect tool; the link is written only while the turn is still current.
      const token = await db.withTenant(tenantId, async (tx) =>
        (await turnStillCurrent(tx, turnOf(context)))
          ? bookingLinkFor(tx, { tenantId, contactId, now, key: config.key })
          : null,
      );
      if (token === null) return TURN_CHANGED;
      const url = bookingUrl(config.webOrigin, token);
      effects.bookingLink = url;
      return { [BOOKING_LINK_KEY]: url, instrucao: BOOKING_LINK_INSTRUCTION };
    },
  });
}

export const bookingLinkTools = (context: ToolContext, config: BookingLinkConfig | undefined) =>
  config ? { [AgendaToolName.bookingLink]: bookingLinkTool(context, config) } : {};

/** The link always reaches (the payment link too, H-210) the client, even if the reply forgot it. */
export function withBookingLink(text: string, url: string | undefined): string {
  return url && !text.includes(url) ? `${text}\n\n${url}` : text;
}
