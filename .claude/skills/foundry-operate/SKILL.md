---
name: foundry-operate
description: Day-to-day SaaS Foundry operator for a project that already has a .foundry/ workspace. Use for requests like "analyse the business state", "what is blocking growth", "prioritise the next deliveries", "prepare a spec-driven feature", "review this implementation", "technical health", "onboarding problems", "acquisition funnel", "costs and unit economics", "next experiment cycle", "update the roadmap from evidence". Reads the project's shared context first; never asks the owner to repeat what is documented.
---

# Foundry operate

Use this skill inside a project repository that contains `.foundry/`. For first adoption use `foundry-adopt`; for a full lifecycle run use `foundry-run`.

## 1. Load context (always, before answering)

Read in this order and stop when you have enough:

1. `.foundry/state.yaml` — stage, current bottleneck, next action, pending approvals.
2. `.foundry/artifacts.yaml` — which document is the source of truth for each area, its owner, status and change policy. Read the canonical files it points to; do not read or create parallel copies.
3. `.foundry/evidence.yaml` — claims (with evidence class E0–E6), accepted decisions, experiments.
4. `.foundry/acceptance.yaml` and the latest file in `.foundry/reports/`.
5. `.foundry/revenue/pipeline.yaml` for commercial questions.
6. The project's own instructions (`CLAUDE.md`, `AGENTS.md`) and task ledger. They win over this skill.

Then run the deterministic gate and use its output as the starting facts:

```bash
foundry check . --format md          # schema, freshness, drift, acceptance, pipeline privacy
foundry artifacts status . --format json
```

If `foundry` is not installed, use `node <path-to-Saas-Foundry>/bin/foundry.js`.

## 2. Route the request

| Request                       | Read first                                               | Run                                         | Typical output                                                                                                                         |
| ----------------------------- | -------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Analyse the business state    | state, evidence, pipeline, latest report                 | `check`, `improve report`, `revenue report` | One-page status: bottleneck, evidence by class, open P0s, next action with owner                                                       |
| What is blocking growth?      | state bottleneck, pipeline, metrics-and-events artifact  | `revenue report`, `improve report`          | The single constraint, the evidence for it, what would falsify it                                                                      |
| Prioritise next deliveries    | task ledger, acceptance, evidence                        | `check`                                     | Ranked list; each item has owner, output, acceptance criteria, measure                                                                 |
| Prepare a spec-driven feature | product-brief, design-system, decisions, task ledger     | `artifacts plan . --changed <id>`           | Spec in the project's spec format: problem, evidence, scope/non-scope, acceptance criteria, tests, metric, rollout, affected artifacts |
| Review this implementation    | diff, linked spec/task, project rules                    | project tests/lint per review level below   | Findings ranked by severity, acceptance criteria verified or not                                                                       |
| Technical health              | engineering docs, CI config, test layout                 | project `check`/test commands               | Gaps in tests, security, observability, with file:line                                                                                 |
| Onboarding problems           | product-brief, metrics-and-events, customer-intelligence | `improve report`                            | Drop-off points from real data only; hypotheses labelled as such                                                                       |
| Acquisition funnel            | metrics-and-events, website-and-conversion, pipeline     | `revenue report --format json`              | Stage counts with numerator/denominator; missing instrumentation                                                                       |
| Costs and unit economics      | cost spec, pricing, positioning-and-offer                | none deterministic yet                      | Table of inputs with source and class; never invent a number                                                                           |
| Next experiment cycle         | evidence experiments, pipeline channels                  | `improve report`                            | One experiment: hypothesis, baseline, metric, guardrails, window, owner, decision date                                                 |
| Update roadmap from evidence  | roadmap/task ledger, evidence, acceptance                | `check --strict`                            | Proposed diff; changes to owner-controlled items wait for approval                                                                     |

## 3. Proportional orchestration

Pick the smallest set of perspectives that covers the risk. Do not convene every specialist for a small change.

| Change type                            | Required perspectives                                                    | Gate                                                              |
| -------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Copy, small UI fix, doc typo           | the owner of that artifact                                               | quick review                                                      |
| Pricing or packaging                   | business, product, engineering (billing), metrics, legal if terms change | owner approval + `artifacts plan --changed positioning-and-offer` |
| Onboarding flow                        | product, design, engineering, analytics, customer success                | technical review + browser check at the project's breakpoints     |
| New integration or provider            | architecture, security, privacy/LGPD, cost, UX                           | full review + external-dependency status recorded                 |
| Data model, auth, permissions, tenancy | engineering, security, privacy                                           | full review + isolation/permission tests                          |
| Release                                | everything touched since last release                                    | release review                                                    |

When two perspectives disagree, record both in the output, name the decision owner from `artifacts.yaml`, and do not resolve it yourself.

## 4. Review levels

- **Quick:** read the diff, run lint and the tests nearest the change.
- **Technical:** quick + typecheck, full unit/integration suite, permission/tenancy tests when touched.
- **Full:** technical + security and privacy pass, browser check, acceptance criteria re-verified with evidence.
- **Release:** full + `foundry check . --strict`, migration rollback path, external dependencies confirmed, acceptance ledger updated.

Never run a more expensive level than the risk requires. Never mark a level passed without the command output.

## 5. Writing back

- Follow each artifact's `change_policy`: `safe_additive` may be edited; `owner_approval` needs the owner's explicit yes; `propose_only` gets a proposal, not an edit.
- When a canonical file changes, bump that artifact's `version` and `updated_at` in `.foundry/artifacts.yaml` in the same change. `foundry check --base <ref>` warns when this is missing.
- Never edit the text of an accepted decision. Mark it `superseded` and add a new decision with alternatives and evidence.
- Record new evidence in `.foundry/evidence.yaml` with the correct class. Agent opinions, simulations and synthetic panels are E6 and never market evidence.
- Record completed work in `.foundry/acceptance.yaml` with named checks and their real results (`passed`, `failed`, `not_run`, `not_applicable`).
- Pipeline records are company-level only and use tags, never free text, names, phones, emails or patient data.

## 6. Hard limits

No outreach, publishing, paid spend, production changes, credential use or provider-account actions without explicit human approval. No fabricated customers, quotes, metrics or results. If something depends on an external action, say exactly what is missing and continue with the independent work.
