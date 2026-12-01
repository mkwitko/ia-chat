import {
  FieldIssue,
  fieldHint,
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
  return field.name === CONSULT
    ? readReais(field.value, max)
    : readField(field.valueAsNumber, max, field.value);
}

/** Reads a field, shows its hint and marks it; a problem when it cannot be used as typed. */
function numberOf(form: HTMLFormElement, name: string, problems: Problem[]): number | undefined {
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
  if (issue === FieldIssue.none) return value;
  problems.push({ field, message: `${limit.label}: ${lowerFirst(message)}` });
  return undefined;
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

function update(form: HTMLFormElement): void {
  const problems: Problem[] = [];
  const unansweredMessages = numberOf(form, 'unanswered', problems);
  const bookingPercent = numberOf(form, 'booking', problems);
  const noShows = numberOf(form, 'noShows', problems);
  const consultReais = numberOf(form, CONSULT, problems);
  form.dataset.state = problems.length > 0 ? INVALID_STATE : '';
  showProblems(form, problems);
  // While a field has a problem the last valid total stays, dimmed by CSS.
  if (
    unansweredMessages === undefined ||
    bookingPercent === undefined ||
    noShows === undefined ||
    consultReais === undefined
  )
    return;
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
  form.addEventListener('input', (event) => {
    update(form);
    // A new hint under the field being typed in must not end up under the keyboard.
    if (event.target instanceof HTMLInputElement && event.target.hasAttribute(INVALID_ATTR)) {
      event.target.closest('.field')?.scrollIntoView({ block: 'nearest' });
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
  });
  update(form);
}
