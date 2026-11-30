// H-53: image reading battery on the candidate models (fictitious images in eval/data/ocr/).
//   pnpm --filter @app/ai exec node eval/run-ocr.ts --models luna,haiku --repeat 2 --max-usd 0.5
// Every run costs money: estimate it and get the owner's ok first (CI never runs this).
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ReadingKind, cleanReading, type RawReading } from '@app/core';
import { DEFAULT_CAPS } from '../src/budget.ts';
import { aiEnvSchema } from '../src/env.ts';
import { createAiGateway } from '../src/gateway.ts';
import { ocrRequest } from '../src/ocr.ts';
import { PRICE_TABLE } from '../src/prices.ts';
import { gatewayModelResolver } from '../src/providers.ts';
import { DEFAULT_ROUTES } from '../src/routing.ts';
import { CANDIDATES } from './candidates.ts';
import { OCR_CASES, type OcrCase } from './data/cases-ocr.ts';
import { memoryUsageStore } from './memory-store.ts';

const IMAGES = new URL('./data/ocr/', import.meta.url);
const MICRO_PER_USD = 1_000_000;
const DEFAULT_MAX_USD = 0.5;
const PNG = 'image/png';
const COST_DIGITS = 4;
const { values } = parseArgs({
  options: {
    models: { type: 'string' },
    repeat: { type: 'string' },
    'max-usd': { type: 'string' },
  },
});

const env = aiEnvSchema.parse(process.env);
const resolver = gatewayModelResolver(env);
const store = memoryUsageStore();
const maxMicro = Number(values['max-usd'] ?? DEFAULT_MAX_USD) * MICRO_PER_USD;
const spent = () => store.entries.reduce((total, entry) => total + Number(entry.costMicroUsd), 0);
const noJudge = { ask: () => Promise.reject(new Error('no judge in the image battery')) };

function failures(item: OcrCase, output: Record<string, unknown>): string[] {
  return Object.entries(item.expected).flatMap(([field, wanted]) =>
    (output[field] ?? null) === wanted
      ? []
      : [`${field}: ${String(output[field])} != ${String(wanted)}`],
  );
}

/** Scores what production keeps: a reading the code drops (type off, empty) counts as `other`. */
function scored(raw: RawReading, kinds: ReadingKind[]): Record<string, unknown> {
  return cleanReading(raw, kinds) ? { ...raw } : DROPPED;
}
const DROPPED = { kind: ReadingKind.other, summary: null };

const names = values.models?.split(',') ?? ['luna', 'haiku'];
let failed = 0;
for (const name of names) {
  const model = CANDIDATES[name];
  if (!model) throw new Error(`unknown model ${name}`);
  const gateway = createAiGateway({
    routes: { ...DEFAULT_ROUTES, ocr: { primary: model } },
    resolver,
    prices: PRICE_TABLE,
    caps: DEFAULT_CAPS,
    store,
    judgeProvider: noJudge,
  });
  for (let round = 0; round < Number(values.repeat ?? 1); round += 1)
    for (const item of OCR_CASES) {
      if (spent() >= maxMicro) throw new Error('spend cap reached');
      const bytes = readFileSync(new URL(`${item.id}.png`, IMAGES));
      const kinds = item.kinds as ReadingKind[];
      const request = ocrRequest({
        tenantId: crypto.randomUUID(),
        kinds,
        image: { bytes, mime: PNG },
      });
      const output = scored(await gateway.extract(request), kinds);
      const wrong = failures(item, output);
      failed += wrong.length ? 1 : 0;
      console.log(`${wrong.length ? 'FALHOU' : 'ok    '} ${name} ${item.id} ${wrong.join('; ')}`);
    }
}
console.log(
  `falhas: ${String(failed)} · custo: US$ ${(spent() / MICRO_PER_USD).toFixed(COST_DIGITS)}`,
);
