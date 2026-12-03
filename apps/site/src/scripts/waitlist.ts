// Waitlist form: checks the e-mail before sending, posts to the API with the Turnstile token the
// widget put in the form, and never clears what the visitor typed unless the request went through.
// When the security check cannot run, the e-mail button becomes the way in.
import { isCompleteEmail, WAITLIST_MESSAGES as MESSAGES } from '../lib/waitlist-copy.ts';

declare global {
  interface Window {
    turnstile?: { reset(): void };
    /** Turnstile calls it by name (data-error-callback) when the check cannot run. */
    waitlistCheckFailed?: () => void;
  }
}

const BOX = '[data-waitlist-box]';
const TOKEN_FIELD = 'cf-turnstile-response';
const EMAIL_FIELD = 'email';
const STATE_SENDING = 'sending';
const STATE_IDLE = 'idle';
const DONE = 'done';
const HttpStatus = { created: 201, tooMany: 429 } as const;
// M-11: the link a business shares is /?ref=CODE. The code rides along in this tab until the form
// is sent; the API keeps it only if some business really has it. Nothing is sent to anyone else.
const REF_PARAM = 'ref';
const REF_STORAGE_KEY = 'referral-code';
const MAX_REF = 16;
const REFERRAL_NOTE = '[data-referral-note]';
// A plan card links to ?plano=<id>#convite: the form starts with that plan chosen.
const PLAN_PARAM = 'plano';
const PLAN_FIELD = 'plan';
const INVITE_HASH = '#convite';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

type SendResult = typeof DONE | keyof Pick<typeof MESSAGES, 'invalid' | 'tooMany' | 'failed'>;

interface Parts {
  box: HTMLElement;
  form: HTMLFormElement;
  email: HTMLInputElement;
  emailError: HTMLElement;
  submit: HTMLButtonElement;
  sendError: HTMLElement;
  sendMessage: HTMLElement;
  mail: HTMLElement;
  fallback: HTMLElement;
  status: HTMLElement;
  done: HTMLElement;
}

function referralCode(): string | undefined {
  const fromUrl = new URLSearchParams(window.location.search).get(REF_PARAM)?.trim();
  try {
    if (fromUrl) sessionStorage.setItem(REF_STORAGE_KEY, fromUrl.slice(0, MAX_REF));
    return sessionStorage.getItem(REF_STORAGE_KEY) ?? undefined;
  } catch {
    return fromUrl?.slice(0, MAX_REF);
  }
}

function field(data: FormData, name: string): string | undefined {
  const value = data.get(name);
  if (value === null || value instanceof File) return undefined;
  return value.trim() || undefined;
}

function emailProblem(email: HTMLInputElement): string | undefined {
  if (email.validity.valueMissing || !email.value.trim()) return MESSAGES.emailMissing;
  if (email.validity.typeMismatch || !isCompleteEmail(email.value)) return MESSAGES.emailInvalid;
  return undefined;
}

function showFieldError(parts: Parts, message: string | undefined): void {
  const text = parts.emailError.querySelector('span');
  if (text) text.textContent = message ?? '';
  parts.emailError.hidden = !message;
  parts.email.setAttribute('aria-invalid', String(Boolean(message)));
}

/** `mail`: the e-mail button is the main way out (the security check did not load). */
function showSendError(parts: Parts, message: string | undefined, mail = false): void {
  parts.sendMessage.textContent = message ?? '';
  parts.sendError.hidden = !message;
  parts.mail.hidden = !mail;
  parts.fallback.hidden = mail;
}

function setSending(parts: Parts, sending: boolean): void {
  parts.form.dataset.state = sending ? STATE_SENDING : STATE_IDLE;
  parts.form.setAttribute('aria-busy', String(sending));
  parts.submit.disabled = sending;
  parts.submit.textContent = sending ? MESSAGES.sending : (parts.submit.dataset.label ?? '');
  parts.status.textContent = sending ? MESSAGES.sending : '';
}

async function post(form: HTMLFormElement, data: FormData, token: string): Promise<SendResult> {
  try {
    const response = await fetch(`${form.dataset.api ?? ''}/api/waitlist`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: field(data, EMAIL_FIELD),
        name: field(data, 'name'),
        specialty: field(data, 'specialty'),
        plan: field(data, PLAN_FIELD),
        ref: referralCode(),
        token,
      }),
    });
    if (response.status === HttpStatus.created) return DONE;
    return response.status === HttpStatus.tooMany ? 'tooMany' : 'invalid';
  } catch {
    return 'failed';
  }
}

function finish(parts: Parts, email: string): void {
  const target = parts.done.querySelector('[data-done-email]');
  if (target) target.textContent = email;
  parts.form.reset();
  parts.form.hidden = true;
  parts.done.hidden = false;
  parts.done.querySelector<HTMLElement>('[data-done-title]')?.focus();
}

async function submit(parts: Parts): Promise<void> {
  showSendError(parts, undefined);
  const problem = emailProblem(parts.email);
  showFieldError(parts, problem);
  if (problem) {
    parts.email.focus();
    return;
  }
  const data = new FormData(parts.form);
  const token = field(data, TOKEN_FIELD);
  if (!token) {
    showSendError(parts, MESSAGES.check, true);
    return;
  }
  setSending(parts, true);
  const result = await post(parts.form, data, token);
  setSending(parts, false);
  // A Turnstile token works once: ask the widget for a fresh one.
  window.turnstile?.reset();
  if (result === DONE) finish(parts, parts.email.value.trim());
  else showSendError(parts, MESSAGES[result]);
}

function again(parts: Parts): void {
  parts.done.hidden = true;
  parts.form.hidden = false;
  parts.email.focus();
}

/** Selects the plan named in the address, when it is one of the options. */
function prefillPlan(form: HTMLFormElement): void {
  const select = form.querySelector(`select[name="${PLAN_FIELD}"]`);
  const wanted = new URLSearchParams(window.location.search).get(PLAN_PARAM);
  if (!(select instanceof HTMLSelectElement) || !wanted) return;
  if ([...select.options].some((option) => option.value === wanted)) select.value = wanted;
}

/** Arriving from a plan card (?plano=…#convite): the cursor waits in the e-mail field. */
function focusOnArrival(email: HTMLInputElement): void {
  const fromPlan = new URLSearchParams(window.location.search).has(PLAN_PARAM);
  if (!fromPlan || window.location.hash !== INVITE_HASH) return;
  // After load: the browser's own jump to #convite would otherwise take the focus back.
  window.addEventListener(
    'load',
    () => {
      email.focus({ preventScroll: true });
      const smooth = !window.matchMedia(REDUCED_MOTION).matches;
      email.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
    },
    { once: true },
  );
}

function need<T extends Element>(box: ParentNode, selector: string, kind: new () => T): T {
  const found = box.querySelector(selector);
  if (!(found instanceof kind)) throw new Error(`Waitlist markup is missing ${selector}`);
  return found;
}

function partsOf(box: HTMLElement): Parts {
  return {
    box,
    form: need(box, 'form', HTMLFormElement),
    email: need(box, `input[name="${EMAIL_FIELD}"]`, HTMLInputElement),
    emailError: need(box, '[data-error-for]', HTMLElement),
    submit: need(box, '[data-submit]', HTMLButtonElement),
    sendError: need(box, '[data-send-error]', HTMLElement),
    sendMessage: need(box, '[data-send-message]', HTMLElement),
    mail: need(box, '[data-mail]', HTMLElement),
    fallback: need(box, '[data-fallback]', HTMLElement),
    status: need(box, '[data-status]', HTMLElement),
    done: need(box, '[data-done]', HTMLElement),
  };
}

const allParts: Parts[] = [];
// The error box already carries the contact e-mail, so a failed check still leaves a way in.
window.waitlistCheckFailed = () => {
  for (const parts of allParts) showSendError(parts, MESSAGES.check, true);
};

for (const box of document.querySelectorAll<HTMLElement>(BOX)) {
  const parts = partsOf(box);
  allParts.push(parts);
  parts.submit.dataset.label = parts.submit.textContent;
  prefillPlan(parts.form);
  // H-74: a visitor with a referral code sees the discount that comes with it.
  const note = box.querySelector<HTMLElement>(REFERRAL_NOTE);
  if (note && referralCode()) note.hidden = false;
  focusOnArrival(parts.email);
  parts.form.addEventListener('submit', (event) => {
    event.preventDefault();
    void submit(parts);
  });
  parts.email.addEventListener('input', () => {
    if (!parts.emailError.hidden) showFieldError(parts, emailProblem(parts.email));
  });
  box.querySelector('[data-again]')?.addEventListener('click', () => {
    again(parts);
  });
}

export {};
