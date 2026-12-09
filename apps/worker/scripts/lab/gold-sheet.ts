// H-138 (FID-01): the owner's labelling sheet. The labelling page (gold/page.html) holding only
// the dev and regression items where a saved judge verdict disagrees with the label, or the label
// is borderline, and the owner has not decided yet. Verdicts come from `pnpm lab:gold --verdicts`
// (already paid for) or, without `--verdicts`, from the judge tags each item kept from its batch
// run. Neither the agent's label nor the judge's output goes in. Local file, calls nothing.
//   pnpm lab:gold-sheet [--verdicts <vereditos.json>] [--out <file.html>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { goldPage, savedVerdictsSchema, sheetItems, storedVerdicts } from './gold-html.ts';
import { readGold } from './gold-set.ts';

const TEMPLATE = new URL('./gold/page.html', import.meta.url).pathname;
const DEFAULT_OUT = new URL('./data/gold-sheet.local.html', import.meta.url).pathname;

const { values } = parseArgs({
  options: {
    verdicts: { type: 'string' },
    out: { type: 'string', default: DEFAULT_OUT },
  },
});

const items = readGold();
const verdicts = values.verdicts
  ? savedVerdictsSchema.parse(JSON.parse(readFileSync(values.verdicts, 'utf8')))
  : storedVerdicts(items);
const shown = sheetItems(items, verdicts);
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, goldPage(shown, readFileSync(TEMPLATE, 'utf8')));
console.log(`Folha de rótulo (${String(shown.length)} conversas): ${values.out}`);
