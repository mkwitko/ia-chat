// H-97: the owner's labelling page for the gold set. One static HTML file, opened locally (no
// hosting, no network): one conversation per screen, "Certo" / "Limítrofe" / "Erro da IA" (H-136),
// optional per-dimension marks and reason, answers kept in the browser (localStorage) and
// downloaded as JSON for `pnpm lab:gold-import`. The agent's labels and the judges' tags are left
// out, so they do not anchor the owner. Synthetic data only. Calls nothing.
// H-137/H-138: every item of one set; by default the holdout, which the owner labels only here
// (the sheet, gold-sheet.ts, never shows it).
//   pnpm lab:gold-page [--split holdout|dev|regression|all] [--file <set.json>] [--out <file>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { goldPage } from './gold-html.ts';
import { readGold, Split } from './gold-set.ts';

const TEMPLATE = new URL('./gold/page.html', import.meta.url).pathname;
const DEFAULT_OUT = new URL('./data/gold-page.local.html', import.meta.url).pathname;
const ALL = 'all';

const { values } = parseArgs({
  options: {
    split: { type: 'string', default: Split.holdout },
    file: { type: 'string' },
    out: { type: 'string', default: DEFAULT_OUT },
  },
});
const chosen = z.enum([...Object.values(Split), ALL]).parse(values.split);
const split = chosen === ALL ? undefined : chosen;
const items = readGold({ file: values.file, split });
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, goldPage(items, readFileSync(TEMPLATE, 'utf8')));
console.log(`Página do conjunto de ouro (${String(items.length)} conversas): ${values.out}`);
