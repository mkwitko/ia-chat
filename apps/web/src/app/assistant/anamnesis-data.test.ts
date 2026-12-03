import { describe, expect, it } from 'vitest';
import {
  ANAMNESIS_MAX_QUESTION_CHARS,
  ANAMNESIS_MAX_QUESTIONS,
  QuestionKind,
  Trigger,
} from './anamnesis-api';
import { ANAMNESIS_TEMPLATES } from './anamnesis-templates';
import { TopicStatus } from '../clinic/clinic-model';
import { anamnesisSummary } from './assistant-model';
import { cleanedQuestions, missingOptions, optionLines } from './use-questions';

// H-81: the ready questionnaires fit the API limits and never ask for a diagnosis.

const DIAGNOSIS = /diagn[óo]stic/i;

describe('ready questionnaires', () => {
  it('fit the limits, with options on every single choice', () => {
    for (const list of Object.values(ANAMNESIS_TEMPLATES)) {
      expect(list.length).toBeGreaterThanOrEqual(6);
      expect(list.length).toBeLessThanOrEqual(ANAMNESIS_MAX_QUESTIONS);
      expect(missingOptions(list)).toBe(false);
      for (const question of list) {
        expect(question.text.length).toBeLessThanOrEqual(ANAMNESIS_MAX_QUESTION_CHARS);
        expect(question.text).not.toMatch(DIAGNOSIS);
      }
    }
  });
});

describe('draft', () => {
  it('drops blank questions and options of non-choice questions', () => {
    const draft = [
      { text: '  Usa remédio?  ', kind: QuestionKind.yesNo, options: ['x'], enabled: true },
      { text: ' ', kind: QuestionKind.text, options: [], enabled: true },
    ];
    expect(cleanedQuestions(draft)).toEqual([
      { text: 'Usa remédio?', kind: QuestionKind.yesNo, options: [], enabled: true },
    ]);
  });

  it('reads options one per line, without blanks', () => {
    expect(optionLines('Sim\n\n Às vezes \nNão\n')).toEqual(['Sim', 'Às vezes', 'Não']);
  });

  it('summary is optional while off and says when the link goes', () => {
    const questions = [{ enabled: true }, { enabled: false }];
    const trigger = Trigger.afterFirstBooking;
    expect(anamnesisSummary({ enabled: false, trigger, questions }).status).toBe(
      TopicStatus.optional,
    );
    expect(anamnesisSummary({ enabled: true, trigger, questions }).value).toContain('1 pergunta');
  });
});
