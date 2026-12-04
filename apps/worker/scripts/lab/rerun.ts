import type { Fixture } from './fixtures.ts';
import { fixtureJob } from './fixtures.ts';
import type { LabRecord } from './job.ts';

// H-85: what `pnpm lab --rerun-stale` says per fixture (the CI job's summary): the recorded
// failure is gone, it happened again, or the conversation did not run (ceiling or quota).
// Ids and invariant names only, no message text.

export const RerunStatus = {
  passed: 'passou',
  failed: 'falhou',
  notRun: 'não rodou',
} as const;

interface Named {
  name: string;
  fixture: Fixture;
}

export function rerunLines(stale: readonly Named[], records: readonly LabRecord[]): string[] {
  if (!stale.length) return ['Nenhuma fixture vencida para regravar.'];
  const lines = stale.map(({ name, fixture }) => {
    const record = records.find((item) => item.id === fixtureJob(fixture).id);
    if (!record) return `- ${RerunStatus.notRun} (teto ou cota): ${name}`;
    if (record.passed) return `- ${RerunStatus.passed} (a falha gravada sumiu): ${name}`;
    const broken = record.findings.map((item) => item.invariant).join(', ') || 'juiz ou checagem';
    return `- ${RerunStatus.failed} (${broken}): ${name}`;
  });
  return ['Regravação ao vivo das fixtures vencidas:', ...lines];
}
