import { HttpTimeout } from '../http-timeout.ts';
import { readMedia } from '../read-media.ts';
import type { ContactRef, SendResult, TemplateRef } from '../types.ts';

// Graph API calls for one phone number (research 01, verified 24/11/2026). v27.0 is the
// version in Meta's current examples.
export const GRAPH_VERSION = 'v27.0';
const GRAPH_ORIGIN = 'https://graph.facebook.com';
const PRODUCT = 'whatsapp';
const READ = 'read';
const TYPING = 'text';
const POST = 'POST';
const JSON_TYPE = 'application/json';

export class CloudApiError extends Error {
  readonly code: string | undefined;
  readonly status: number;
  constructor(status: number, code: string | undefined, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface CloudClientConfig {
  phoneNumberId: string;
  accessToken: string;
  fetch?: typeof fetch | undefined;
}

export type CloudClient = ReturnType<typeof createCloudClient>;

export function createCloudClient(config: CloudClientConfig) {
  const call = graphCaller(config);
  const messages = `${config.phoneNumberId}/messages`;
  return {
    async sendText(
      to: ContactRef,
      text: string,
      opts: { replyTo?: string } = {},
    ): Promise<SendResult> {
      const body = {
        ...recipient(to),
        type: 'text',
        text: { body: text, preview_url: false },
        ...(opts.replyTo ? { context: { message_id: opts.replyTo } } : {}),
      };
      return sent(await call(messages, body));
    },
    /** H-106: a text with quick-reply buttons (inside the 24 h window). */
    sendButtons: async (to: ContactRef, text: string, buttons: readonly string[]) =>
      sent(await call(messages, { ...recipient(to), ...interactiveBody(text, buttons) })),
    async sendTemplate(
      to: ContactRef,
      template: TemplateRef,
      vars: readonly string[],
    ): Promise<SendResult> {
      const body = { ...recipient(to), type: 'template', template: templateBody(template, vars) };
      return sent(await call(messages, body));
    },
    /** Marks the message read and shows "typing…" for up to 25 s (spec 03, step 1 of a turn). */
    async markReadAndTyping(providerMessageId: string): Promise<void> {
      await call(messages, {
        messaging_product: PRODUCT,
        status: READ,
        message_id: providerMessageId,
        typing_indicator: { type: TYPING },
      });
    },
    downloadMedia: (mediaId: string) => downloadMedia(config, call, mediaId),
  };
}

/** Media URLs expire in 5 minutes (spec 03): resolve and download in one go. */
async function downloadMedia(
  config: CloudClientConfig,
  call: GraphCall,
  mediaId: string,
): Promise<{ bytes: Buffer; mime: string }> {
  const info = (await call(mediaId)) as { url: string; mime_type: string };
  const response = await (config.fetch ?? fetch)(info.url, {
    headers: auth(config),
    signal: AbortSignal.timeout(HttpTimeout.mediaMs),
  });
  if (!response.ok) throw new CloudApiError(response.status, undefined, 'media download failed');
  return { bytes: await readMedia(response), mime: info.mime_type };
}

export type GraphCall = (path: string, body?: object, method?: string) => Promise<unknown>;

/** The id that comes back with the tap; the title is what the patient reads and what we store. */
const replyOf = (title: string) => ({ id: title.toLowerCase(), title });

function interactiveBody(text: string, buttons: readonly string[]) {
  const action = { buttons: buttons.map((title) => ({ type: 'reply', reply: replyOf(title) })) };
  return { type: 'interactive', interactive: { type: 'button', body: { text }, action } };
}

function templateBody(template: TemplateRef, vars: readonly string[]) {
  const parameters = vars.map((value) => ({ type: 'text', text: value }));
  const buttons = (template.buttons ?? []).map((title, index) => ({
    type: 'button',
    sub_type: 'quick_reply',
    index: String(index),
    parameters: [{ type: 'payload', payload: replyOf(title).id }],
  }));
  const components = [...(parameters.length ? [{ type: 'body', parameters }] : []), ...buttons];
  return { name: template.name, language: { code: template.language }, components };
}

interface GraphError {
  code?: number;
  message?: string;
  error_subcode?: number;
  error_user_title?: string;
}

/** "Invalid parameter" alone says nothing: Meta's own title tells what was refused. */
const reasonOf = ({ message, error_subcode, error_user_title }: GraphError = {}): string =>
  [message ?? 'graph request failed', error_subcode, error_user_title].filter(Boolean).join(' | ');

export function graphCaller(config: Pick<CloudClientConfig, 'accessToken' | 'fetch'>): GraphCall {
  return async (path: string, body?: object, method?: string): Promise<unknown> => {
    const init: RequestInit = body
      ? {
          method: POST,
          headers: { ...auth(config), 'content-type': JSON_TYPE },
          body: JSON.stringify(body),
        }
      : { headers: auth(config), ...(method ? { method } : {}) };
    const response = await (config.fetch ?? fetch)(`${GRAPH_ORIGIN}/${GRAPH_VERSION}/${path}`, {
      ...init,
      signal: AbortSignal.timeout(HttpTimeout.callMs),
    });
    const payload = (await response.json()) as { error?: GraphError };
    if (!response.ok) {
      throw new CloudApiError(
        response.status,
        payload.error?.code?.toString(),
        reasonOf(payload.error),
      );
    }
    return payload;
  };
}

// nv: sending to a BSUID when the patient hides the phone (research 01) is not confirmed;
// phone first, BSUID otherwise. Check with the Meta test number.
function recipient(to: ContactRef): Record<string, string> {
  const id = to.phoneE164?.replace('+', '') ?? to.bsuid;
  if (!id) throw new CloudApiError(0, undefined, 'contact has neither phone nor BSUID');
  return { messaging_product: PRODUCT, recipient_type: 'individual', to: id };
}

function sent(payload: unknown): SendResult {
  const id = (payload as { messages?: { id?: string }[] }).messages?.[0]?.id;
  if (!id) throw new CloudApiError(0, undefined, 'graph response without message id');
  return { providerMessageId: id };
}

/** No token (the code exchange authenticates by app secret in the query): no header. */
function auth(config: Pick<CloudClientConfig, 'accessToken'>): Record<string, string> {
  return config.accessToken ? { authorization: `Bearer ${config.accessToken}` } : {};
}
