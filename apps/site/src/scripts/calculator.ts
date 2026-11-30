import { fieldHint, lostRevenue, MAX_COUNT, MAX_REAIS, readField } from '../lib/calculator.ts';
import { formatBrl } from '../lib/money.ts';

// Progressive enhancement: the form works as plain inputs, this only recomputes the result.

const FORM = '[data-calculator]';
const BAR = '[data-calc-bar]';
const RESULT = '[data-calc-result]';
const OUTPUT = (name: string) => `[data-out="${name}"]`;
const FORMULA = (name: string) => `[data-formula="${name}"]`;
const HINT = (name: string) => `[data-clamp="${name}"]`;
const INVALID_ATTR = 'aria-invalid';
const MAX_PERCENT = 100;
const CENTS = 100;

const plain = (limit: string) => limit;
const LIMITS: Record<string, { max: number; unit: (limit: string) => string }> = {
  unanswered: { max: MAX_COUNT, unit: plain },
  booking: { max: MAX_PERCENT, unit: (limit) => `${limit}%` },
  noShows: { max: MAX_COUNT, unit: plain },
  consult: { max: MAX_REAIS, unit: (limit) => `R$ ${limit}` },
};

/** Reads a field into a whole number inside its limits and says why when it had to change it. */
function numberOf(form: HTMLFormElement, name: string): number {
  const field = form.elements.namedItem(name);
  const limit = LIMITS[name];
  if (!(field instanceof HTMLInputElement) || !limit) return 0;
  const { value, issue } = readField(field.valueAsNumber, limit.max, field.value);
  const message = fieldHint(issue, limit.max, limit.unit);
  const hint = form.querySelector<HTMLElement>(HINT(name));
  if (hint) {
    hint.hidden = !message;
    hint.textContent = message;
  }
  if (message) field.setAttribute(INVALID_ATTR, 'true');
  else field.removeAttribute(INVALID_ATTR);
  return value;
}

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

function text(form: HTMLFormElement, selector: string, value: string): void {
  const node = form.querySelector(selector);
  if (node) node.textContent = value;
}

function update(form: HTMLFormElement): void {
  const input = {
    unansweredMessages: numberOf(form, 'unanswered'),
    bookingPercent: numberOf(form, 'booking'),
    noShows: numberOf(form, 'noShows'),
    consultReais: numberOf(form, 'consult'),
  };
  const result = lostRevenue(input);
  const ticket = formatBrl(input.consultReais * CENTS);
  text(form, OUTPUT('unanswered'), formatBrl(result.unansweredCents));
  text(form, OUTPUT('noShows'), formatBrl(result.noShowCents));
  text(form, OUTPUT('total'), formatBrl(result.totalCents));
  text(form, OUTPUT('bar'), formatBrl(result.totalCents));
  text(
    form,
    FORMULA('unanswered'),
    `${plural(input.unansweredMessages, 'mensagem', 'mensagens')} × ${String(input.bookingPercent)}% × ${ticket}`,
  );
  text(form, FORMULA('noShows'), `${plural(input.noShows, 'falta', 'faltas')} × ${ticket}`);
}

/** Shows the bottom bar only while the result card is still below the screen (phones; CSS hides it
 * on wide screens). */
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
