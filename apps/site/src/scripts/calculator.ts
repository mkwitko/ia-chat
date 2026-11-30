import {
  FieldIssue,
  fieldHint,
  FIX_FIELD,
  lostRevenue,
  MAX_COUNT,
  MAX_REAIS,
  readField,
  readReais,
  type FieldReading,
} from '../lib/calculator.ts';
import { formatBrl, reaisToCents } from '../lib/money.ts';

// Progressive enhancement: the form works as plain inputs, this only recomputes the result. While
// any field has a problem, the result says so instead of showing a total built from it.

const FORM = '[data-calculator]';
const BAR = '[data-calc-bar]';
const RESULT = '[data-calc-result]';
const OUTPUT = (name: string) => `[data-out="${name}"]`;
const FORMULA = (name: string) => `[data-formula="${name}"]`;
const HINT = (name: string) => `[data-clamp="${name}"]`;
const INVALID_ATTR = 'aria-invalid';
const INVALID_STATE = 'invalid';
const MAX_PERCENT = 100;
const NO_VALUE = '—';
const CONSULT = 'consult';

const plain = (limit: string) => limit;
const LIMITS: Record<string, { max: number; unit: (limit: string) => string }> = {
  unanswered: { max: MAX_COUNT, unit: plain },
  booking: { max: MAX_PERCENT, unit: (limit) => `${limit}%` },
  noShows: { max: MAX_COUNT, unit: plain },
  [CONSULT]: { max: MAX_REAIS, unit: (limit) => `R$ ${limit}` },
};

function read(field: HTMLInputElement, max: number): FieldReading {
  return field.name === CONSULT
    ? readReais(field.value, max)
    : readField(field.valueAsNumber, max, field.value);
}

/** Reads a field, shows its hint and marks it; returns undefined when it cannot be used as typed. */
function numberOf(form: HTMLFormElement, name: string): number | undefined {
  const field = form.elements.namedItem(name);
  const limit = LIMITS[name];
  if (!(field instanceof HTMLInputElement) || !limit) return undefined;
  const { value, issue } = read(field, limit.max);
  const message = fieldHint(issue, limit.max, limit.unit);
  const hint = form.querySelector<HTMLElement>(HINT(name));
  if (hint) {
    hint.hidden = !message;
    hint.textContent = message;
  }
  if (message) field.setAttribute(INVALID_ATTR, 'true');
  else field.removeAttribute(INVALID_ATTR);
  return issue === FieldIssue.none ? value : undefined;
}

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

function text(form: HTMLFormElement, selector: string, value: string): void {
  const node = form.querySelector(selector);
  if (node) node.textContent = value;
}

function showProblem(form: HTMLFormElement): void {
  for (const name of ['total', 'bar']) text(form, OUTPUT(name), FIX_FIELD);
  for (const name of ['unanswered', 'noShows']) {
    text(form, OUTPUT(name), NO_VALUE);
    text(form, FORMULA(name), '');
  }
}

function update(form: HTMLFormElement): void {
  const unansweredMessages = numberOf(form, 'unanswered');
  const bookingPercent = numberOf(form, 'booking');
  const noShows = numberOf(form, 'noShows');
  const consultReais = numberOf(form, CONSULT);
  const ok =
    unansweredMessages !== undefined &&
    bookingPercent !== undefined &&
    noShows !== undefined &&
    consultReais !== undefined;
  form.dataset.state = ok ? '' : INVALID_STATE;
  if (!ok) {
    showProblem(form);
    return;
  }
  const result = lostRevenue({ unansweredMessages, bookingPercent, noShows, consultReais });
  const ticket = formatBrl(reaisToCents(consultReais));
  text(form, OUTPUT('unanswered'), formatBrl(result.unansweredCents));
  text(form, OUTPUT('noShows'), formatBrl(result.noShowCents));
  text(form, OUTPUT('total'), formatBrl(result.totalCents));
  text(form, OUTPUT('bar'), formatBrl(result.totalCents));
  text(
    form,
    FORMULA('unanswered'),
    `${plural(unansweredMessages, 'mensagem', 'mensagens')} × ${String(bookingPercent)}% × ${ticket}`,
  );
  text(form, FORMULA('noShows'), `${plural(noShows, 'falta', 'faltas')} × ${ticket}`);
}

/** Shows the bottom bar only while the result card is still below the screen (phones; CSS hides it
 * on wide screens and while a field has focus, so it never covers what is being typed). */
function followTotal(form: HTMLFormElement): void {
  const bar = form.querySelector<HTMLElement>(BAR);
  const result = form.querySelector(RESULT);
  if (!bar || !result) return;
  new IntersectionObserver(([entry]) => {
    bar.hidden = !entry || entry.isIntersecting || entry.boundingClientRect.top < 0;
  }).observe(result);
}

for (const form of document.querySelectorAll<HTMLFormElement>(FORM)) {
  followTotal(form);
  form.addEventListener('input', () => {
    update(form);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
  });
  update(form);
}
