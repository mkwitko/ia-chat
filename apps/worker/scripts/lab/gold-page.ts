// H-97: the owner's labelling page for the gold set. One static HTML file, opened locally (no
// hosting, no network): one conversation per screen, "Certo" / "Erro da IA" and an optional
// reason, answers kept in the browser (localStorage) and downloaded as JSON for
// `pnpm lab:gold-import`. The agent's labels and the judges' tags are left out, so they do not
// anchor the owner. Synthetic data only. Calls nothing.
//   pnpm lab:gold-page [--out <file.html>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { goldPage, readGold } from './gold-set.ts';

const TEMPLATE = new URL('./gold/page.html', import.meta.url).pathname;
const DEFAULT_OUT = new URL('./data/gold-page.local.html', import.meta.url).pathname;
const { values } = parseArgs({ options: { out: { type: 'string', default: DEFAULT_OUT } } });

const html = goldPage(readGold(), readFileSync(TEMPLATE, 'utf8'));
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, html);
console.log(`Página do conjunto de ouro: ${values.out}`);
