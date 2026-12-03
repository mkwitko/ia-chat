import { KnowledgeDocumentKind } from '@app/db';
import { pageText } from '../../onboarding/prefill/page-text.ts';
import type { PageFetcher } from '../../onboarding/prefill/safe-fetch.ts';
import { checkedText, type Extracted } from './extract.ts';

// H-78: one page of the professional's own site as a source. The fetch is the prefill's guarded
// one (spec 09): private and internal addresses refused at connect time, 8 s, 1 MB, 3 redirects.
// Here only https is accepted.

export const SITE_UNREADABLE = 'site_unreadable';
const HTTPS = 'https:';
const MAX_NAME = 120;
const ROOT = '/';

export type SiteRead = Extracted | { ok: false; error: typeof SITE_UNREADABLE };

export function isHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw).protocol === HTTPS;
  } catch {
    return false;
  }
}

/** "consultorio.com.br/duvidas": what the card shows. */
export function siteName(raw: string): string {
  const url = new URL(raw);
  const path = url.pathname === ROOT ? '' : url.pathname.replace(/\/$/, '');
  return (url.hostname + path).slice(0, MAX_NAME);
}

export async function extractSite(raw: string, fetchPage: PageFetcher): Promise<SiteRead> {
  if (!isHttpsUrl(raw)) return { ok: false, error: SITE_UNREADABLE };
  let page: string;
  try {
    page = await fetchPage(raw);
  } catch {
    return { ok: false, error: SITE_UNREADABLE };
  }
  return checkedText(pageText(page), {
    kind: KnowledgeDocumentKind.site,
    sizeBytes: Buffer.byteLength(page),
  });
}
