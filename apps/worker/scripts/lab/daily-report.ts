import { readRecords } from '@app/ai/lab';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { LabProfile } from './cell.ts';
import { labRecordSchema, type LabRecord } from './job.ts';
import { Collection, outFile } from './plan.ts';
import { reportLines } from './report.ts';

// H-89: the daily loop's summary (lab-daily.yml): pass rate and failure clusters per track, for
// the job summary, and the issue body listing the new reproduced failures by fixture name and
// (H-91) the judge-only failures by conversation id, as suspicions. No
// message content: transcripts stay in the results files and fixtures (the workflow artifact).
//   node apps/worker/scripts/lab/daily-report.ts --issue <path> --new-fixtures <list>
// (the list: fixture file names this run wrote, one per line; the summary goes to stdout)

const TRACKS: readonly { title: string; file: string }[] = [
  { title: 'Matriz (configurational)', file: outFile(Collection.configurational) },
  { title: 'Piloto (Ortoprax)', file: outFile(Collection.configurational, LabProfile.pilot) },
  { title: 'Adversarial', file: outFile(Collection.adversarial) },
  { title: 'Comportamental', file: outFile(Collection.behavioral) },
  { title: 'Caçador de falhas', file: outFile(Collection.bugHunt) },
];

const NONE_LINE = '- nenhuma';

const { values } = parseArgs({
  options: { issue: { type: 'string' }, 'new-fixtures': { type: 'string' } },
});

const read = (file: string): LabRecord[] =>
  existsSync(file) ? readRecords(file, labRecordSchema) : [];

/** Fixtures this run wrote: reproduced failures of the product (live.ts confirms each one). */
function newFixtures(): string[] {
  const list = values['new-fixtures'];
  if (!list || !existsSync(list)) return [];
  return readFileSync(list, 'utf8').split('\n').filter(Boolean);
}

const sections = TRACKS.map(({ title, file }) => ({ title, records: read(file) }));
const summary = sections.flatMap(({ title, records }) => [
  `### ${title}`,
  '',
  ...reportLines(records).map((text) => `    ${text}`),
  '',
]);
const fixtures = newFixtures();
console.log(['## Lab diário', '', ...summary].join('\n'));

/** H-91: failed by the judge alone (no invariant, no check): suspicions, never dropped silently. */
const judgeOnly = (record: LabRecord): boolean =>
  !record.passed && !record.findings.length && !record.checks.length;

const suspicions = sections.flatMap(({ title, records }) =>
  records
    .filter(judgeOnly)
    .map(
      (record) =>
        `- ${title}: \`${record.id}\` (${(record.judge?.failures ?? []).join(', ')})`,
    ),
);

if (values.issue && (fixtures.length || suspicions.length)) {
  const rates = sections.map(({ title, records }) => {
    const passed = records.filter((record) => record.passed).length;
    return `- ${title}: ${String(passed)}/${String(records.length)}`;
  });
  const body = [
    'Falhas do produto reproduzidas pela fita nesta rodada (nome da fixture; a conversa sintética está no artefato do job):',
    '',
    ...(fixtures.length ? fixtures.map((name) => `- \`${name}\``) : [NONE_LINE]),
    '',
    '### Suspeitas (só juiz)',
    '',
    'Reprovadas só pelo juiz, sem invariante nem checagem quebrada: ler a conversa no artefato e classificar (produto, falso positivo do juiz ou aceitável).',
    '',
    ...(suspicions.length ? suspicions : [NONE_LINE]),
    '',
    'Taxa por coleção:',
    ...rates,
    '',
    'Nada muda prompt ou produção sozinho: cada correção é um PR.',
  ];
  writeFileSync(values.issue, body.join('\n'));
}
