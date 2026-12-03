import { createHash, randomBytes } from 'node:crypto';
import * as z from 'zod';

// H-81: the public link of one questionnaire. The token is `<tenant id>.<secret>`: the tenant
// lets the API open the right RLS scope; only the secret's hash is stored, so a database copy
// never holds a working link. 24 random bytes: not guessable.

const SECRET_BYTES = 24;
const ENCODING = 'base64url';
const SEPARATOR = '.';
const HASH = 'sha256';
const SECRET_PATTERN = /^[\w-]{32}$/;
const tenantSchema = z.uuid();

export const ANAMNESIS_PAGE = '/anamnese';

export const hashSecret = (secret: string) => createHash(HASH).update(secret).digest(ENCODING);

export function makeLinkToken(tenantId: string): { token: string; secretHash: string } {
  const secret = randomBytes(SECRET_BYTES).toString(ENCODING);
  return { token: `${tenantId}${SEPARATOR}${secret}`, secretHash: hashSecret(secret) };
}

export function readLinkToken(token: string): { tenantId: string; secret: string } | null {
  const [tenantId, secret, extra] = token.split(SEPARATOR);
  if (extra !== undefined || !secret || !SECRET_PATTERN.test(secret)) return null;
  return tenantSchema.safeParse(tenantId).success && tenantId ? { tenantId, secret } : null;
}

/** The token goes in the fragment: browsers never send it, so no server or preview logs it. */
export const anamnesisUrl = (webOrigin: string, token: string) =>
  `${webOrigin}${ANAMNESIS_PAGE}#${token}`;

/**
 * The one message the assistant sends after a first booking (H-81): what it is for, that every
 * question can be skipped and that the answers go only to the professional. Fixed in code.
 */
export function anamnesisLinkText(businessName: string, url: string): string {
  return `${businessName} preparou algumas perguntas para se preparar para a sua primeira consulta. Responder é opcional e você pode pular qualquer pergunta; as respostas vão só para o profissional. ${url}`;
}
