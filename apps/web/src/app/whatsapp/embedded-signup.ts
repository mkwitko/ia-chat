import type { SignupResult } from './whatsapp-api';

// Meta Embedded Signup v5 in the browser (docs read 03/12/2026): the Facebook SDK opens Meta's
// popup; the code comes in the login callback, the WABA and number in a `message` event.
// Coexistence is offered: the professional may keep using the WhatsApp Business app.

const SDK_URL = 'https://connect.facebook.net/en_US/sdk.js';
const GRAPH_VERSION = 'v27.0';
const META_HOST = 'facebook.com';
const SIGNUP_TYPE = 'WA_EMBEDDED_SIGNUP';
const SignupEvent = {
  finish: 'FINISH',
  finishCoexistence: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING',
} as const;
/** v5 (20/10/2026): the WhatsApp Business app option is on by default; v2/v3 ended 15/10/2026. */
const SIGNUP_VERSION = 'v5';
const RESPONSE_TYPE = 'code';
const SDK_FAILED = 'facebook sdk did not load';
/**
 * The session message may arrive after the login callback (coexistence finishes on the phone).
 * Past this wait the code alone goes to the API, which finds the WABA from the token.
 */
const SESSION_WAIT_MS = 15_000;

interface FacebookSdk {
  init: (options: object) => void;
  login: (
    callback: (response: { authResponse?: { code?: string } | null }) => void,
    options: object,
  ) => void;
}

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

let loading: Promise<FacebookSdk> | null = null;

function loadSdk(appId: string): Promise<FacebookSdk> {
  loading ??= new Promise<FacebookSdk>((resolve, reject) => {
    window.fbAsyncInit = () => {
      if (!window.FB) {
        reject(new Error(SDK_FAILED));
        return;
      }
      window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version: GRAPH_VERSION });
      resolve(window.FB);
    };
    const script = document.createElement('script');
    Object.assign(script, { src: SDK_URL, async: true, defer: true, crossOrigin: 'anonymous' });
    script.onerror = () => {
      loading = null;
      reject(new Error(SDK_FAILED));
    };
    document.body.append(script);
  });
  return loading;
}

type Session = Pick<SignupResult, 'wabaId' | 'phoneNumberId' | 'coexistence'>;

function fromMeta(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return host === META_HOST || host.endsWith(`.${META_HOST}`);
  } catch {
    return false;
  }
}

/** The WABA (and number) of a finished signup; null for anything else. */
function sessionOf(event: MessageEvent<unknown>): Session | null {
  if (!fromMeta(event.origin) || !(event.data instanceof Object || isText(event.data))) return null;
  try {
    const info = (isText(event.data) ? JSON.parse(event.data) : event.data) as {
      type?: string;
      event?: string;
      data?: { waba_id?: string; messaging_account_ids?: string[]; phone_number_id?: string };
    };
    if (info.type !== SIGNUP_TYPE) return null;
    // v5 sends `messaging_account_ids` in place of `waba_id`; without either the API finds it.
    const wabaId = info.data?.waba_id ?? info.data?.messaging_account_ids?.[0];
    const ids = {
      ...(wabaId ? { wabaId } : {}),
      ...(info.data?.phone_number_id ? { phoneNumberId: info.data.phone_number_id } : {}),
    };
    if (info.event === SignupEvent.finishCoexistence) return { ...ids, coexistence: true };
    return info.event === SignupEvent.finish ? { ...ids, coexistence: false } : null;
  } catch {
    return null;
  }
}

// eslint-disable-next-line no-restricted-syntax -- typeof needs its literal to narrow
const isText = (value: unknown): value is string => typeof value === 'string';

/** Opens Meta's popup; null when the professional closes it without finishing. */
export async function runEmbeddedSignup(ids: {
  appId: string;
  configId: string;
}): Promise<SignupResult | null> {
  const sdk = await loadSdk(ids.appId);
  return new Promise((resolve) => {
    let session: Session | null = null;
    let code: string | null = null;
    const done = (result: SignupResult | null) => {
      window.removeEventListener('message', onMessage);
      resolve(result);
    };
    const settle = () => {
      if (code && session) done({ code, ...session });
    };
    const onMessage = (event: MessageEvent<unknown>) => {
      if (!fromMeta(event.origin)) return;
      session = sessionOf(event) ?? session;
      settle();
    };
    window.addEventListener('message', onMessage);
    sdk.login((response) => {
      code = response.authResponse?.code ?? null;
      if (!code) {
        done(null);
        return;
      }
      settle();
      setTimeout(() => {
        // Coexistence is what we offer; the API checks the number before using it.
        if (code) done({ code, coexistence: true, ...(session ?? {}) });
      }, SESSION_WAIT_MS);
    }, loginOptions(ids.configId));
  });
}

/** Embedded Signup v5: offers the coexistence option (the Business app keeps working). */
const loginOptions = (configId: string) => ({
  config_id: configId,
  response_type: RESPONSE_TYPE,
  override_default_response_type: true,
  extras: {
    setup: {},
    version: SIGNUP_VERSION,
  },
});
