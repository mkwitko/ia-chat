import {
  DEFAULT_CONVERSION_ONE_IN,
  DEFAULT_HOURS,
  diagnose,
  type Conversation,
  type Diagnostic,
} from '@app/core';
import { loadChats } from '../lib/diagnostic-files.ts';
import { maskBrl, moneyEstimate, resultRows } from '../lib/diagnostic-view.ts';
import { formatBrl } from '../lib/money.ts';

// Everything runs in this page: the files are read with File APIs, parsed and counted in memory.
// Nothing is sent, stored or put in an event (checked by diagnostic-files.test.ts).

const ROOT = '[data-diagnostic]';
const select = (root: ParentNode, query: string): HTMLElement | null =>
  root.querySelector<HTMLElement>(query);
const selectInput = (root: ParentNode, query: string): HTMLInputElement | null =>
  root.querySelector<HTMLInputElement>(query);
const PRICE = '[name="price"]';
const SETUP = '[data-setup]';
const RESULT = '[data-result]';
const NAME_FIELD = 'owner';
const DAY_FIELD = 'day';
const MAX_NAMES = 12;
const FILE_ERROR =
  'Não consegui ler esse arquivo. Escolha o .txt (ou o .zip) de "Exportar conversa".';
const EMPTY_ERROR =
  'Não encontrei mensagens nesses arquivos. Confira se são conversas exportadas do WhatsApp.';

interface State {
  conversations: Conversation[];
}

function showNames(root: HTMLElement, names: readonly string[]): void {
  const list = select(root, '[data-names]');
  if (!list) return;
  list.replaceChildren(
    ...names.slice(0, MAX_NAMES).map((name, index) => {
      const label = document.createElement('label');
      label.className = 'choice';
      const input = document.createElement('input');
      Object.assign(input, { type: 'radio', name: NAME_FIELD, value: name, checked: index === 0 });
      label.append(input, ` ${name}`);
      return label;
    }),
  );
}

function readHours(root: HTMLElement) {
  const days = [...root.querySelectorAll<HTMLInputElement>(`input[name="${DAY_FIELD}"]:checked`)];
  const hour = (name: string, fallback: number): number => {
    const value = selectInput(root, `[name="${name}"]`)?.valueAsNumber;
    return value === undefined || Number.isNaN(value) ? fallback : value;
  };
  return {
    days: days.map((box) => Number(box.value)),
    startHour: hour('start', DEFAULT_HOURS.startHour),
    endHour: hour('end', DEFAULT_HOURS.endHour),
  };
}

function setText(root: HTMLElement, query: string, text: string): void {
  const node = select(root, query);
  if (node) node.textContent = text;
}

function showRows(root: HTMLElement, diagnostic: Diagnostic): void {
  const list = select(root, '[data-rows]');
  list?.replaceChildren(
    ...resultRows(diagnostic).flatMap(({ label, value }) => {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      return [term, detail];
    }),
  );
}

function showMoney(root: HTMLElement, diagnostic: Diagnostic): void {
  const price = selectInput(root, PRICE);
  const one = selectInput(root, '[name="conversion"]');
  const { cents } = maskBrl(price?.value ?? '');
  const typed = one?.valueAsNumber ?? Number.NaN;
  const conversionOneIn = typed > 0 ? typed : DEFAULT_CONVERSION_ONE_IN;
  const money = moneyEstimate(diagnostic, { sessionCents: cents, conversionOneIn });
  const ready = cents > 0;
  const total = select(root, '[data-money-ready]');
  if (total) total.hidden = !ready;
  const empty = select(root, '[data-money-empty]');
  if (empty) empty.hidden = ready;
  setText(root, '[data-money-total]', formatBrl(money.monthlyCents));
  setText(root, '[data-money-formula]', money.formula);
  const plans = select(root, '[data-plans]');
  plans?.replaceChildren(
    ...money.plans.map(({ name, price: planPrice, sentence }) => {
      const item = document.createElement('li');
      const note = ready && sentence ? `: ${sentence}` : '';
      item.textContent = `${name}, ${planPrice} por mês${note}`;
      return item;
    }),
  );
}

function recompute(root: HTMLElement, state: State): void {
  const owner = selectInput(root, `input[name="${NAME_FIELD}"]:checked`)?.value;
  const result = select(root, RESULT);
  if (!owner || !result) return;
  const diagnostic = diagnose({
    conversations: state.conversations,
    owner,
    hours: readHours(root),
  });
  result.hidden = diagnostic === null;
  if (!diagnostic) return;
  showRows(root, diagnostic);
  showMoney(root, diagnostic);
}

function setError(root: HTMLElement, message: string): void {
  const node = select(root, '[data-error]');
  if (!node) return;
  node.textContent = message;
  node.hidden = message.length === 0;
}

async function onFiles(root: HTMLElement, state: State, files: File[]): Promise<void> {
  setError(root, '');
  try {
    const loaded = await loadChats(files);
    if (loaded.names.length === 0) {
      setError(root, EMPTY_ERROR);
      return;
    }
    state.conversations = loaded.conversations;
    showNames(root, loaded.names);
    const setup = select(root, SETUP);
    if (setup) setup.hidden = false;
    recompute(root, state);
  } catch {
    setError(root, FILE_ERROR);
  }
}

function init(root: HTMLElement): void {
  const state: State = { conversations: [] };
  const picker = selectInput(root, 'input[type="file"]');
  picker?.addEventListener('change', () => {
    void onFiles(root, state, [...(picker.files ?? [])]);
  });
  const price = selectInput(root, PRICE);
  price?.addEventListener('input', () => {
    price.value = maskBrl(price.value).text;
  });
  select(root, SETUP)?.addEventListener('input', () => {
    recompute(root, state);
  });
}

for (const root of document.querySelectorAll<HTMLElement>(ROOT)) init(root);
