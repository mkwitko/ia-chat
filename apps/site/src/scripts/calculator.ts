import {
  FieldIssue,
  fieldHint,
  lostRevenue,
  MAX_COUNT,
  MAX_REAIS,
  nextSnapshot,
  readCount,
  readReais,
  type CalculatorSnapshot,
  type FieldReading,
} from '../lib/calculator.ts';
import { formatBrl, reaisToCents } from '../lib/money.ts';

// Progressive enhancement: the form works as plain inputs, this only recomputes the result. While
// any field has a problem, the total, the bottom bar and the breakdown keep the last valid snapshot,
// dimmed, and the list above the total names the field.

const FORM = '[data-calculator]';
const BAR = '[data-calc-bar]';
const RESULT = '[data-calc-result]';
const PROBLEMS = '[data-calc-problems]';
const OUTPUT = (name: string) => `[data-out="${name}"]`;
const FORMULA = (name: string) => `[data-formula="${name}"]`;
const HINT = (name: string) => `[data-clamp="${name}"]`;
const INVALID_ATTR = 'aria-invalid';
const INVALID_STATE = 'invalid';
const MAX_PERCENT = 100;
const CONSULT = 'consult';

const plain = (limit: string) => limit;
/** `label` names the field in the problem list above the total. */
const LIMITS: Record<string, { max: number; unit: (limit: string) => string; label: string }> = {
  unanswered: { max: MAX_COUNT, unit: plain, label: 'Mensagens sem resposta' },
  booking: { max: MAX_PERCENT, unit: (limit) => `${limit}%`, label: 'Quantas % marcariam' },
  noShows: { max: MAX_COUNT, unit: plain, label: 'Faltas por mês' },
  [CONSULT]: { max: MAX_REAIS, unit: (limit) => `R$ ${limit}`, label: 'Valor de uma consulta' },
};

interface Problem {
  field: HTMLInputElement;
  message: string;
}

function read(field: HTMLInputElement, max: number): FieldReading {
  if (field.name === CONSULT) return readReais(field.value, max);
  const typed = {
    valueAsNumber: field.valueAsNumber,
    text: field.value,
    badInput: field.validity.badInput,
  };
  return readCount(typed, max);
}

const MISSING: FieldReading = { issue: FieldIssue.invalid };

/** Reads a field, shows its hint and marks it; a problem when it cannot be used as typed. */
function readingOf(form: HTMLFormElement, name: string, problems: Problem[]): FieldReading {
  const field = form.elements.namedItem(name);
  const limit = LIMITS[name];
  if (!(field instanceof HTMLInputElement) || !limit) return MISSING;
  const reading = read(field, limit.max);
  const message = fieldHint(reading.issue, limit.max, limit.unit);
  const hint = form.querySelector<HTMLElement>(HINT(name));
  if (hint) {
    hint.hidden = !message;
    hint.textContent = message;
  }
  if (message) field.setAttribute(INVALID_ATTR, 'true');
  else field.removeAttribute(INVALID_ATTR);
  if (reading.issue !== FieldIssue.none) {
    problems.push({ field, message: `${limit.label}: ${lowerFirst(message)}` });
  }
  return reading;
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

function text(form: HTMLFormElement, selector: string, value: string): void {
  const node = form.querySelector(selector);
  if (node) node.textContent = value;
}

/** One link per field with a problem; following it puts the cursor in that field. */
function showProblems(form: HTMLFormElement, problems: readonly Problem[]): void {
  const list = form.querySelector<HTMLElement>(PROBLEMS);
  if (!list) return;
  list.replaceChildren(
    ...problems.map(({ field, message }) => {
      const link = document.createElement('a');
      link.href = `#${field.id}`;
      link.textContent = message;
      link.addEventListener('click', (event) => {
        event.preventDefault();
        field.focus();
      });
      const item = document.createElement('li');
      item.append(link);
      return item;
    }),
  );
  list.hidden = problems.length === 0;
}

function render(form: HTMLFormElement, { input, result }: CalculatorSnapshot): void {
  const ticket = formatBrl(reaisToCents(input.consultReais));
  text(form, OUTPUT('unanswered'), formatBrl(result.unansweredCents));
  text(form, OUTPUT('noShows'), formatBrl(result.noShowCents));
  text(form, OUTPUT('total'), formatBrl(result.totalCents));
  text(form, OUTPUT('bar'), formatBrl(result.totalCents));
  const messages = plural(input.unansweredMessages, 'mensagem', 'mensagens');
  text(form, FORMULA('unanswered'), `${messages} × ${String(input.bookingPercent)}% × ${ticket}`);
  text(form, FORMULA('noShows'), `${plural(input.noShows, 'falta', 'faltas')} × ${ticket}`);
}

/** The server-rendered example: what stays on screen if the page loads with a field already wrong. */
function initialSnapshot(form: HTMLFormElement): CalculatorSnapshot {
  const input = {
    unansweredMessages: Number(form.dataset.unanswered),
    bookingPercent: Number(form.dataset.booking),
    noShows: Number(form.dataset.noShows),
    consultReais: Number(form.dataset.consult),
  };
  return { input, result: lostRevenue(input) };
}

/** Recomputes from the fields, or keeps `last` (dimmed) while any field has a problem. */
function update(form: HTMLFormElement, last: CalculatorSnapshot): CalculatorSnapshot {
  const problems: Problem[] = [];
  const readings = {
    unansweredMessages: readingOf(form, 'unanswered', problems),
    bookingPercent: readingOf(form, 'booking', problems),
    noShows: readingOf(form, 'noShows', problems),
    consultReais: readingOf(form, CONSULT, problems),
  };
  const { snapshot, stale } = nextSnapshot(readings, last);
  form.dataset.state = stale ? INVALID_STATE : '';
  showProblems(form, problems);
  render(form, snapshot);
  return snapshot;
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
  let last = initialSnapshot(form);
  form.addEventListener('input', (event) => {
    last = update(form, last);
    // A new hint under the field being typed in must not end up under the keyboard.
    if (event.target instanceof HTMLInputElement && event.target.hasAttribute(INVALID_ATTR)) {
      event.target.closest('.field')?.scrollIntoView({ block: 'nearest' });
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
  });
  last = update(form, last);
}
