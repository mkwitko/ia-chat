import { describe, expect, it } from 'vitest';
import {
  AnamnesisKind,
  YES_NO,
  anamnesisLinkText,
  anamnesisQuestionsSchema,
  answerSheet,
  hashSecret,
  makeLinkToken,
  readLinkToken,
} from './index.ts';

// H-81: the questionnaire's shape, the answers checked against it and the link token.

const QUESTIONS = [
  { text: 'O que trouxe você até aqui?', kind: AnamnesisKind.text, options: [], enabled: true },
  { text: 'Usa algum remédio?', kind: AnamnesisKind.yesNo, options: [], enabled: true },
  {
    text: 'Com que frequência faz atividade física?',
    kind: AnamnesisKind.choice,
    options: ['Nunca', 'Às vezes', 'Sempre'],
    enabled: true,
  },
];
const TENANT = '0190a6f2-1111-7000-8000-000000000001';

describe('questionnaire', () => {
  it('needs options only for single choice', () => {
    const noOptions = [{ ...QUESTIONS[2], options: [] }];
    expect(anamnesisQuestionsSchema.safeParse(QUESTIONS).success).toBe(true);
    expect(anamnesisQuestionsSchema.safeParse(noOptions).success).toBe(false);
  });

  it('refuses more than 12 questions and a long one', () => {
    const many = Array.from({ length: 13 }, () => QUESTIONS[0]);
    const long = [{ ...QUESTIONS[0], text: 'a'.repeat(161) }];
    expect(anamnesisQuestionsSchema.safeParse(many).success).toBe(false);
    expect(anamnesisQuestionsSchema.safeParse(long).success).toBe(false);
  });
});

describe('answer sheet', () => {
  it('pairs each answer with its question and drops the skipped ones', () => {
    const sheet = answerSheet(QUESTIONS, ['Dor nas costas', null, 'Às vezes']);
    expect(sheet).toEqual([
      { question: QUESTIONS[0]?.text, answer: 'Dor nas costas' },
      { question: QUESTIONS[2]?.text, answer: 'Às vezes' },
    ]);
  });

  it('accepts all skipped (the client said no)', () => {
    expect(answerSheet(QUESTIONS, [null, null, null])).toEqual([]);
  });

  it('refuses a yes/no or choice outside its options and a wrong count', () => {
    expect(answerSheet(QUESTIONS, [null, 'talvez', null])).toBeNull();
    expect(answerSheet(QUESTIONS, [null, YES_NO[0], 'Todo dia'])).toBeNull();
    expect(answerSheet(QUESTIONS, [null])).toBeNull();
  });
});

describe('link token', () => {
  it('carries the tenant and a secret that is stored only hashed', () => {
    const { token, secretHash } = makeLinkToken(TENANT);
    const read = readLinkToken(token);
    expect(read?.tenantId).toBe(TENANT);
    expect(read && hashSecret(read.secret)).toBe(secretHash);
    expect(token).not.toContain(secretHash);
  });

  it('rejects a malformed token', () => {
    for (const bad of ['', 'abc', `${TENANT}.`, 'not-a-uuid.secretsecretsecretsecret'])
      expect(readLinkToken(bad)).toBeNull();
  });

  it('the message tells it is optional and only for the professional', () => {
    const text = anamnesisLinkText('Clínica Exemplo', 'https://painel.exemplo/anamnese#x');
    expect(text).toContain('pular');
    expect(text).toContain('só para');
    expect(text).toContain('https://painel.exemplo/anamnese#x');
  });
});
