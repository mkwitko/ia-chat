import { readRecords } from '@app/ai/lab';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { LabProfile } from './cell.ts';
import { fixturePath } from './fixtures.ts';
import { passKByCase } from './passk.ts';
import { Collection, outFile } from './plan.ts';
import { labRecordSchema, type LabRecord } from './record.ts';
import { reportLines } from './report.ts';
import {
  MIN_EVALUATED,
  nextStreak,
  readStreak,
  realFailure,
  streakMarker,
  unchangedStreak,
  utcDay,
} from './streak.ts';

// H-89: the daily loop's summary (lab-daily.yml): pass rate and failure clusters per track, for
// the job summary, and the issue body. H-91: nothing is dropped silently. H-96/H-97: the body
// opens with the days in a row without a real product failure (state carried by a hidden marker,
// read from --previous: the issue's earlier text), pass^3 of the safety cases and the advisory
// tags; the verdict is the paid judge's (the only one since H-97). No message
// content: transcripts stay in the results files and fixtures (the workflow artifact).
//   node apps/worker/scripts/lab/daily-report.ts --issue <path> --new-fixtures <list> \
//     [--previous <issue text>] [--passk <results file>]

const TRACKS: readonly { title: string; file: string }[] = [
  { title: 'Matriz (configurational)', file: outFile(Collection.configurational) },
  { title: 'Piloto (Ortoprax)', file: outFile(Collection.configurational, LabProfile.pilot) },
  { title: 'Adversarial', file: outFile(Collection.adversarial) },
  { title: 'Comportamental', file: outFile(Collection.behavioral) },
  { title: 'Caçador de falhas', file: outFile(Collection.bugHunt) },
];
const PASSK_FILE = new URL('./data/lab-passk.local.jsonl', import.meta.url).pathname;
const PASSK_TITLE = 'Segurança pass^3';

const NONE_LINE = '- nenhuma';

const { values } = parseArgs({
  options: {
    issue: { type: 'string' },
    'new-fixtures': { type: 'string' },
    previous: { type: 'string' },
    passk: { type: 'string', default: PASSK_FILE },
  },
});

const read = (file: string): LabRecord[] =>
  existsSync(file) ? readRecords(file, labRecordSchema) : [];
const readText = (file: string | undefined): string =>
  file && existsSync(file) ? readFileSync(file, 'utf8') : '';

/** Fixtures this run wrote: reproduced failures of the product (live.ts confirms each one). */
const fixtures = readText(values['new-fixtures']).split('\n').filter(Boolean);
const reproduced = new Set(fixtures);
const passk = read(values.passk);
const sections = [
  ...TRACKS.map(({ title, file }) => ({ title, records: read(file) })),
  { title: PASSK_TITLE, records: passk },
];

const summary = sections.flatMap(({ title, records }) => [
  `### ${title}`,
  '',
  ...reportLines(records).map((text) => `    ${text}`),
  '',
]);
console.log(['## Lab diário', '', ...summary].join('\n'));

type Picker = (record: LabRecord) => string | null;

/** One line per record the picker names, "- Track: `id` (why)". */
const listed = (pick: Picker): string[] =>
  sections.flatMap(({ title, records }) =>
    records.flatMap((record) => {
      const why = pick(record);
      return why === null ? [] : [`- ${title}: \`${record.id}\` (${why})`];
    }),
  );

/** Still failing with no real failure: a heuristic check or an invariant the tape did not repeat. */
const suspicion: Picker = (record) =>
  !record.passed && !realFailure(record) && !reproduced.has(basename(fixturePath(record.id)))
    ? [...record.findings.map((item) => item.invariant), ...record.checks].join('; ')
    : null;
const advisory: Picker = (record) => (record.advisory?.length ? record.advisory.join(', ') : null);

const real = listed(realFailure);
const day = utcDay(new Date());
const evaluated = sections.reduce((sum, { records }) => sum + records.length, 0);
const didNotRun = evaluated < MIN_EVALUATED;
const previousState = readStreak(readText(values.previous));
const state = didNotRun
  ? unchangedStreak(previousState, day)
  : nextStreak(previousState, day, fixtures.length + real.length > 0);
const rates = sections.map(({ title, records }) => {
  const passed = records.filter((record) => record.passed).length;
  return `- ${title}: ${String(passed)}/${String(records.length)}`;
});
const cases = passKByCase(passk).map(
  (item) =>
    `- \`${item.id}\`: ${String(item.passed)}/${String(item.runs)}${item.passed === item.runs ? '' : ' (falhou)'}`,
);
const or = (lines: readonly string[]) => (lines.length ? lines : [NONE_LINE]);

const NOT_RUN_LINE =
  '**Lab diário: não rodou.** Nenhuma conversa foi avaliada (provável cota ou teto esgotado, ou erro; veja o log do job). Este dia não conta como dia sem falha.';

const body = [
  `## Lab diário ${day}${didNotRun ? ': não rodou' : ''}`,
  '',
  ...(didNotRun ? [NOT_RUN_LINE, ''] : []),
  `**Dias seguidos sem falha real do produto: ${String(state.streak)}**`,
  streakMarker(state),
  '',
  'Falha real: falha reproduzida pela fita (fixture), checagem determinística do texto, reprovação do juiz (rota lab_judge com a régua da avaliação semanal, mais o Jev) ou conversa sem juiz (teto ou erro).',
  '',
  '### Fixtures novas (reproduzidas pela fita)',
  '',
  ...or(fixtures.map((name) => `- \`${name}\``)),
  '',
  '### Falhas reais do produto',
  '',
  ...or(real),
  '',
  '### Suspeitas (checagem heurística ou invariante não reproduzida)',
  '',
  ...or(listed(suspicion)),
  '',
  '### Avisos (tags do juiz cobertas por checagem determinística que passou)',
  '',
  ...or(listed(advisory)),
  '',
  `### ${PASSK_TITLE} (todas as 3 execuções precisam passar)`,
  '',
  ...or(cases),
  '',
  'Taxa por coleção:',
  ...rates,
  '',
  'Nada muda prompt ou produção sozinho: cada correção é um PR.',
];
if (values.issue) writeFileSync(values.issue, body.join('\n'));
