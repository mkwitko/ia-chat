import { createHmac, randomBytes } from 'node:crypto';

// H-83: the client's personal booking link. Same token as the anamnesis link (H-81):
// `<tenant id>.<secret>`, only the secret's hash stored, the token in the URL fragment. With a
// key the secret is an HMAC of the link id, so the live link can be sent again without being
// stored; without one it is random and every request makes a new link.

export const BOOKING_PAGE = '/agendar';
export const BOOKING_LINK_TTL_DAYS = 7;
/** The page's day strip and the slots the API computes for it. */
export const BOOKING_LINK_DAYS = 14;

const SECRET_BYTES = 24;
const ENCODING = 'base64url';
const HMAC = 'sha256';

export function bookingSecret(linkId: string, key: string | undefined): string {
  const bytes = key
    ? createHmac(HMAC, key).update(linkId).digest().subarray(0, SECRET_BYTES)
    : randomBytes(SECRET_BYTES);
  return bytes.toString(ENCODING);
}

/** The token goes in the fragment: browsers never send it, so no server or preview logs it. */
export const bookingUrl = (webOrigin: string, token: string) =>
  `${webOrigin}${BOOKING_PAGE}#${token}`;

/** The text the panel copies with the link, fixed in code. */
export function bookingLinkText(businessName: string, url: string): string {
  return `Olá! Este é o seu link para ver os horários livres de ${businessName} e marcar o que preferir. Vale por ${String(BOOKING_LINK_TTL_DAYS)} dias. ${url}`;
}
