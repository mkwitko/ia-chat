import { ChevronRight, Eye } from 'lucide-react';
import { useScenarios, type Scenario } from './simulator-api';
import { SimulatorCopy as Copy } from './simulator-copy';

// H-129: seven fixed scenarios. A tap runs the whole conversation turn by turn; nothing is saved.

export function ScenarioPicker({
  onPick,
  disabled,
}: Readonly<{ onPick: (scenario: Scenario) => void; disabled: boolean }>) {
  const scenarios = useScenarios().data?.scenarios ?? [];
  if (scenarios.length === 0) return null;
  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <h2 className="text-lg">{Copy.scenariosTitle}</h2>
        <p className="text-sm text-pretty text-muted-foreground">{Copy.scenariosHint}</p>
      </div>
      <ul className="grid gap-2 md:grid-cols-2">
        {scenarios.map((scenario) => (
          <li key={scenario.key}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onPick(scenario);
              }}
              className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-muted/50 px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            >
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-medium">{scenario.title}</span>
                <span className="text-sm text-pretty text-muted-foreground">
                  {Copy.turns(scenario.turns.flat().length)}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** After (or while) a scenario runs: what to look at in the answers. */
export function ScenarioCheck({ scenario }: Readonly<{ scenario: Scenario }>) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-muted/50 p-4 text-sm">
      <Eye className="mt-0.5 size-5 shrink-0 text-jade-ink" strokeWidth={1.75} aria-hidden="true" />
      <p className="text-pretty">
        <span className="font-semibold">{Copy.checkLabel(scenario.title)}</span> {scenario.check}
      </p>
    </div>
  );
}
