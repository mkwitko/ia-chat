import { OFF, ON } from './service-fields';
import { listOf } from './template-model';
import { FieldKind, type Template } from './template-types';

// H-291: what the assistant should or should not do, in the owner's words (H-77).

const MAX_RULE = 160;
const RULES_FULL = 'Você já tem 8 orientações, o máximo. Tire uma antes.';
const NO_RULE = 'Você ainda não deu nenhuma orientação.';

const ruleAdd: Template = {
  id: 'rule-add',
  label: 'Dar uma orientação',
  empty: ({ playbookFull }) => (playbookFull ? RULES_FULL : undefined),
  fields: [
    {
      id: 'rule',
      label: 'O que ele deve ou não deve fazer?',
      hint: 'Ex.: Não peça o e-mail da pessoa.',
      kind: FieldKind.long,
      max: MAX_RULE,
    },
  ],
  build: ({ rule = '' }) => [{ kind: 'playbook_add', text: rule.trim() }],
};
/** By position: the text of a rule may have commas, which separate the ticked ones. */
const ruleSwitches: Template = {
  id: 'rule-switches',
  label: 'Ver, pausar ou voltar orientações',
  empty: ({ playbook }) => (playbook.length > 0 ? undefined : NO_RULE),
  fields: [
    {
      id: 'on',
      label: 'Deixe marcadas as que ele deve seguir',
      kind: FieldKind.checks,
      optional: true,
      choices: ({ playbook }) =>
        playbook.map(({ text }, index) => ({ value: String(index), label: text })),
      start: ({ playbook }) =>
        playbook.flatMap(({ enabled }, index) => (enabled ? [String(index)] : [])).join(','),
    },
  ],
  build: ({ on }, { playbook }) =>
    playbook.flatMap(({ text, enabled }, index) => {
      const kept = listOf(on).includes(String(index));
      if (kept === enabled) return [];
      return [{ kind: 'edit', field: 'playbookActive', target: text, value: kept ? ON : OFF }];
    }),
};
const ruleRemove: Template = {
  id: 'rule-remove',
  label: 'Tirar uma orientação',
  empty: ({ playbook }) => (playbook.length > 0 ? undefined : NO_RULE),
  fields: [
    {
      id: 'rule',
      label: 'Qual orientação?',
      kind: FieldKind.select,
      choices: ({ playbook }) => playbook.map(({ text }) => ({ value: text, label: text })),
    },
  ],
  build: ({ rule }) => [{ kind: 'remove', what: 'playbook_step', target: rule }],
};

export const RULE_TEMPLATES: readonly Template[] = [ruleAdd, ruleSwitches, ruleRemove];
