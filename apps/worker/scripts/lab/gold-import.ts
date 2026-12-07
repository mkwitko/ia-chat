// H-97: the owner's answers from the gold page ("Baixar respostas (JSON)") written into the gold
// set as `owner` labels, which take precedence over the agent's. Calls nothing.
//   pnpm lab:gold-import <respostas.json>
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  applyOwnerLabels,
  goldLabel,
  ownerAnswersSchema,
  readGold,
  writeGold,
} from './gold-set.ts';

const [file] = parseArgs({ allowPositionals: true }).positionals;
if (!file) throw new Error('usage: pnpm lab:gold-import <respostas.json>');

const answers = ownerAnswersSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
const before = readGold();
const { items, unknown } = applyOwnerLabels(before, answers);
await writeGold(items);

const changed = items.filter((item, index) => {
  const old = before[index];
  return item.owner && old && item.owner.product !== old.product;
});
const labelled = items.filter((item) => item.owner).length;
console.log(`Rótulos do dono: ${String(labelled)}/${String(items.length)} no conjunto de ouro.`);
console.log(`Discordam do rótulo do agente: ${String(changed.length)}`);
for (const item of changed)
  console.log(`- ${item.id}: dono diz ${goldLabel(item) ? 'erro da IA' : 'certo'}`);
if (unknown.length) console.log(`Ids fora do conjunto (ignorados): ${unknown.join(', ')}`);
