import { lostRevenue, MAX_COUNT, MAX_REAIS } from '../lib/calculator.ts';
import { formatBrl } from '../lib/money.ts';

// Progressive enhancement: the form works as plain inputs, this only recomputes the result.

const FORM = '[data-calculator]';
const OUTPUT = (name: string) => `[data-out="${name}"]`;
const FORMULA = (name: string) => `[data-formula="${name}"]`;
const HINT = (name: string) => `[data-clamp="${name}"]`;
const MAX_PERCENT = 100;
const CENTS = 100;

const LIMITS: Record<string, { max: number; hint: string }> = {
  unanswered: { max: MAX_COUNT, hint: `Usamos no máximo ${String(MAX_COUNT)}.` },
  booking: { max: MAX_PERCENT, hint: 'Usamos no máximo 100%.' },
  noShows: { max: MAX_COUNT, hint: `Usamos no máximo ${String(MAX_COUNT)}.` },
  consult: { max: MAX_REAIS, hint: `Usamos no máximo R$ ${MAX_REAIS.toLocaleString('pt-BR')}.` },
};

/** Reads a field, clamps it to its limit and shows the inline hint when it had to. */
function numberOf(form: HTMLFormElement, name: string): number {
  const field = form.elements.namedItem(name);
  if (!(field instanceof HTMLInputElement)) return 0;
  const raw = field.valueAsNumber || 0;
  const limit = LIMITS[name];
  const clamped = Math.min(limit ? limit.max : raw, Math.max(0, raw));
  const hint = form.querySelector<HTMLElement>(HINT(name));
  if (hint && limit) {
    hint.hidden = clamped === raw;
    hint.textContent = limit.hint;
  }
  return clamped;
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
  text(
    form,
    FORMULA('unanswered'),
    `${String(input.unansweredMessages)} mensagens × ${String(input.bookingPercent)}% × ${ticket}`,
  );
  text(form, FORMULA('noShows'), `${String(input.noShows)} faltas × ${ticket}`);
}

for (const form of document.querySelectorAll<HTMLFormElement>(FORM)) {
  form.addEventListener('input', () => {
    update(form);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
  });
  update(form);
}
