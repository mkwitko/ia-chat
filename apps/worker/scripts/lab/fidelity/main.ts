import type { FidelityRecord } from '../record.ts';
import type { GoldItem } from '../gold-set.ts';
import { biasLines, type Perturbation } from './bias.ts';
import { agreementLine, rubricValidated, savedAgreement } from './calibration.ts';
import { capabilityLines } from './capability.ts';
import { compare, compareLines } from './compare.ts';
import { costCompareLines, costLines } from './cost.ts';
import { biasCost, liveCost, type LivePlan } from './estimate.ts';
import { batteryMismatches, evaluateGates, GateId, GateStatus } from './gates.ts';
import { batteryLines, costText, gateLines, metricSections } from './report.ts';

// FID-05 (H-147): `pnpm eval:fidelity`. Offline by default, at zero cost: the battery with its
// tapes through the real turn, the records already saved, the agreement of the verdicts already
// recorded. The live estimate is always printed first; `--live` needs `--yes` and stays under
// `--max-usd`. It never changes a prompt or a rule. Exit code 1 only when something measured
// failed (a tape run not as declared, an operation invariant); the release verdict is printed.

const MICRO_PER_USD = 1_000_000;
const CODE_ONLY = 'só código (fitas)';
const NOT_CALLED =
  'Ao vivo: nada foi chamado. Rode de novo com --yes (pago: só com a aprovação do dono).';

export interface FidelityOptions {
  live: boolean;
  yes: boolean;
  models: readonly string[];
  repeat: number;
  maxUsd: number;
  baseline: readonly FidelityRecord[] | null;
  /** Live records of earlier authorized runs. */
  saved: readonly FidelityRecord[];
}

export interface LiveResult {
  records: FidelityRecord[];
  bias: { perturbation: Perturbation; flipped: boolean }[];
}

export interface FidelityDeps {
  print: (line: string) => void;
  /** The tape battery; null without a lab database. */
  tapes: (() => Promise<FidelityRecord[]>) | null;
  gold: readonly GoldItem[];
  plan: Omit<LivePlan, 'models' | 'repeat'>;
  /** H-174: which scenarios were selected and why (--only, --changed), printed first. */
  selection?: readonly string[];
  live: (options: Pick<FidelityOptions, 'models' | 'repeat' | 'maxUsd'>) => Promise<LiveResult>;
}

export async function evalFidelity(options: FidelityOptions, deps: FidelityDeps): Promise<number> {
  const { print } = deps;
  print(`pnpm eval:fidelity, ${options.live ? 'ao vivo' : 'offline (custo zero)'}.`);
  deps.selection?.forEach(print);
  const tapes = deps.tapes ? await deps.tapes() : [];
  if (deps.tapes) batteryLines(tapes).forEach(print);
  else print('Bateria com fitas: não medido (sem LAB_DATABASE_URL; scripts/lab-db.sh).');
  const fresh = await liveStep(options, deps);
  const live = [...options.saved, ...fresh.records];
  const validated = rubricValidated(deps.gold);
  print('Concordância dos vereditos já gravados (juiz do lote × rótulo, dono primeiro):');
  savedAgreement(deps.gold).map(agreementLine).forEach(print);
  print(
    `Rubrica validada (H-136 e H-260, conjunto protegido: ≥ 30 rótulos do dono, ≥ 10 reprovados, ≥ 90% de acerto em cada lado): ${validated ? 'sim' : 'não'}`,
  );
  print(`Viés do juiz (H-148), ${String(deps.plan.pairs.length)} pares perturbados do dev:`);
  biasLines(fresh.bias).forEach(print);
  metricSections([...tapes, ...live]).forEach(print);
  costLines(live).forEach(print);
  capabilityLines([...tapes, ...live]).forEach(print);
  const failedInvariants = gatesStep({ tapes, live, validated }, print);
  compareStep(options, { tapes, live }).forEach(print);
  return batteryMismatches(tapes).length || failedInvariants ? 1 : 0;
}

async function liveStep(options: FidelityOptions, deps: FidelityDeps): Promise<LiveResult> {
  const none: LiveResult = { records: [], bias: [] };
  const cost = liveCost({ ...deps.plan, models: options.models, repeat: options.repeat });
  const label = `Estimativa ao vivo (${options.models.join(', ')}, ${String(options.repeat)}×, juiz ${deps.plan.judgeModel})`;
  deps.print(costText(label, cost));
  deps.print(
    costText(
      '  dos quais pares de viés do juiz',
      biasCost({ ...deps.plan, models: [], repeat: 0 }),
    ),
  );
  if (!options.live) return none;
  if (!options.yes) {
    deps.print(NOT_CALLED);
    return none;
  }
  if (cost.microUsd > BigInt(Math.round(options.maxUsd * MICRO_PER_USD))) {
    deps.print(
      `Ao vivo: estimativa acima de --max-usd ${String(options.maxUsd)}; nada foi chamado.`,
    );
    return none;
  }
  return deps.live(options);
}

interface Records {
  tapes: readonly FidelityRecord[];
  live: readonly FidelityRecord[];
}

/** Gates per live model (tapes join each for the invariants); code only without a live run. */
function gatesStep(
  { tapes, live, validated }: Records & { validated: boolean },
  print: (line: string) => void,
): boolean {
  const models = [...new Set(live.map((record) => record.run.model))];
  const groups = models.length
    ? models.map((model) => [model, live.filter((r) => r.run.model === model)] as const)
    : [[CODE_ONLY, []] as const];
  let failed = false;
  for (const [title, mine] of groups) {
    const gates = evaluateGates({
      records: [...tapes, ...mine],
      rubricValidated: validated,
      ownerQuality: null,
    });
    const invariants = gates.find((gate) => gate.id === GateId.invariants);
    failed ||= invariants?.status === GateStatus.failed;
    gateLines(title, gates).forEach(print);
  }
  return failed;
}

/** `--baseline` against this run (live when there is one, else the tapes); else model 1 × others. */
function compareStep(options: FidelityOptions, { tapes, live }: Records): string[] {
  if (options.baseline) {
    const current = live.length ? live : tapes;
    return [
      'Comparação base × candidato:',
      ...compareLines(compare(options.baseline, current)),
      ...costCompareLines(options.baseline, current),
    ];
  }
  const [first, ...others] = [...new Set(live.map((record) => record.run.model))];
  if (!first || !others.length) return ['Comparação: sem base (use --baseline <arquivo>).'];
  const of = (model: string) => live.filter((record) => record.run.model === model);
  return others.flatMap((model) => [
    `Comparação ${first} × ${model}:`,
    ...compareLines(compare(of(first), of(model))),
    ...costCompareLines(of(first), of(model)),
  ]);
}
