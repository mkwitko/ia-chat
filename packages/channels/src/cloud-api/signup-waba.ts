import * as z from 'zod';
import { graphCaller } from './client.ts';
import type { CodeExchange } from './signup.ts';

// When Meta's popup does not hand the WABA to the page in time (coexistence can take minutes on
// the phone), the business token itself says which WABA it was granted for (debug_token).

const MANAGEMENT_SCOPE = 'whatsapp_business_management';
const APP_TOKEN_SEPARATOR = '|';

const debugSchema = z.object({
  data: z.object({
    granular_scopes: z
      .array(z.object({ scope: z.string(), target_ids: z.array(z.string()).optional() }))
      .default([]),
  }),
});

/** The WABAs the client's token can manage, from Meta's token debugger (app token auth). */
export async function grantedWabaIds(
  input: Omit<CodeExchange, 'code'> & { token: string },
): Promise<string[]> {
  const query = new URLSearchParams({
    input_token: input.token,
    access_token: `${input.appId}${APP_TOKEN_SEPARATOR}${input.appSecret}`,
  });
  const call = graphCaller({ accessToken: '', fetch: input.fetch });
  const { data } = debugSchema.parse(await call(`debug_token?${query.toString()}`));
  return data.granular_scopes
    .filter((grant) => grant.scope === MANAGEMENT_SCOPE)
    .flatMap((grant) => grant.target_ids ?? []);
}
