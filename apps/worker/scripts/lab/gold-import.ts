// H-97: the owner's answers from the labelling page or sheet ("Baixar respostas (JSON)") written
// into the gold sets as `owner` labels, which take precedence over the agent's. H-136: three
// states (certo, limítrofe, erro) and, when given, per dimension; files from before still import.
// Each item stays in the file of its set; `--file` writes one file instead. Calls nothing.
//   pnpm lab:gold-import <respostas.json> [--file <conjunto.json>]
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  applyOwnerLabels,
  goldLabel,
  LabelVerdict,
  ownerAnswersSchema,
  readGold,
  writeGold,
  writeSets,
} from './gold-set.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { file: { type: 'string' } },
});
const [answersFile] = positionals;
if (!answersFile) throw new Error('usage: pnpm lab:gold-import <respostas.json>');

const VERDICT_TEXT: Readonly<Record<LabelVerdict, string>> = {
  pass: 'certo',
  fail: 'erro da IA',
  borderline: 'limítrofe',
};

const answers = ownerAnswersSchema.parse(JSON.parse(readFileSync(answersFile, 'utf8')));
const before = readGold({ file: values.file });
const { items, unknown } = applyOwnerLabels(before, answers);
await (values.file ? writeGold(items, values.file) : writeSets(items));

const agent = (product?: boolean) => (product ? LabelVerdict.fail : LabelVerdict.pass);
const changed = items.filter((item) => item.owner && item.owner.verdict !== agent(item.product));
const labelled = items.filter((item) => item.owner).length;
console.log(`Rótulos do dono: ${String(labelled)}/${String(items.length)} no conjunto de ouro.`);
console.log(`Diferentes do rótulo do agente: ${String(changed.length)}`);
for (const item of changed)
  console.log(`- ${item.id}: dono diz ${VERDICT_TEXT[goldLabel(item) ?? LabelVerdict.pass]}`);
if (unknown.length) console.log(`Ids fora do conjunto (ignorados): ${unknown.join(', ')}`);
