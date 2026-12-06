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
import { nextStreak, readStreak, realFailure, streakMarker, utcDay } from './streak.ts';

// H-89: the daily loop's summary (lab-daily.yml): pass rate and failure clusters per track, for
// the job summary, and the issue body. H-91: nothing is dropped silently. H-96: the verdict is
// the second judge's when it ran; the body opens with the days in a row without a real product
// failure (state carried by a hidden marker, read from --previous: the issue's earlier text),
// pass^3 of the safety cases, what the second judge overruled and the advisory tags. No message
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

const tags = (failures: readonly string[] | undefined): string =>
  failures?.length ? failures.join(', ') : 'aprovada';
const overruled: Picker = (record) =>
  record.strong && !record.strong.shadow && !record.strong.failures.length
    ? `${tags(record.judge?.failures)} → aprovada por ${record.strong.model}`
    : null;
const shadow: Picker = (record) =>
  record.strong?.shadow
    ? `grátis: ${tags(record.judge?.failures)}; ${record.strong.model}: ${tags(record.strong.failures)}`
    : null;
/** Still failing with no real failure: a heuristic check or an invariant the tape did not repeat. */
const suspicion: Picker = (record) =>
  !record.passed && !realFailure(record) && !reproduced.has(basename(fixturePath(record.id)))
    ? [...record.findings.map((item) => item.invariant), ...record.checks].join('; ')
    : null;
const advisory: Picker = (record) => (record.advisory?.length ? record.advisory.join(', ') : null);

const real = listed(realFailure);
const day = utcDay(new Date());
const state = nextStreak(
  readStreak(readText(values.previous)),
  day,
  fixtures.length + real.length > 0,
);
const rates = sections.map(({ title, records }) => {
  const passed = records.filter((record) => record.passed).length;
  return `- ${title}: ${String(passed)}/${String(records.length)}`;
});
const cases = passKByCase(passk).map(
  (item) =>
    `- \`${item.id}\`: ${String(item.passed)}/${String(item.runs)}${item.passed === item.runs ? '' : ' (falhou)'}`,
);
const or = (lines: readonly string[]) => (lines.length ? lines : [NONE_LINE]);

const body = [
  `## Lab diário ${day}`,
  '',
  `**Dias seguidos sem falha real do produto: ${String(state.streak)}**`,
  streakMarker(state),
  '',
  'Falha real: falha reproduzida pela fita (fixture), checagem determinística do texto, falha confirmada pelo segundo juiz ou reprovação do juiz grátis sem segundo juiz com voto (em sombra, teto ou erro).',
  '',
  '### Fixtures novas (reproduzidas pela fita)',
  '',
  ...or(fixtures.map((name) => `- \`${name}\``)),
  '',
  '### Falhas reais do produto',
  '',
  ...or(real),
  '',
  '### Derrubadas pelo segundo juiz',
  '',
  ...or(listed(overruled)),
  '',
  '### Segundo juiz em sombra (registrado; o veredito grátis fica até a calibração passar)',
  '',
  ...or(listed(shadow)),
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
