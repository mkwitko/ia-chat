import { MessageType } from '@app/db';
import { describe, expect, it } from 'vitest';
import {
  HEALTH_URGENCY_TERMS,
  prefilter,
  PrefilterKind,
  urgencyClass,
  UrgencyClass,
} from './prefilter.ts';

const bodilyUrgency = (said: Parameters<typeof urgencyClass>[0]) =>
  urgencyClass(said) === UrgencyClass.physical;

const text = (value: string) => ({ type: MessageType.text, text: value });

describe('deterministic pre-filters (spec 04, "Fluxo de um turno")', () => {
  it('catches urgency in any message, with typos and without accents', () => {
    for (const message of [
      'to com dor no peito agora',
      'to com uma dor forte no peito agora',
      'muita falta de ar mesmo',
      'Estou com FALTA DE AR',
      'meu pai desmaiou',
      'acordei com a boca torta',
      'penso em acabar com tudo',
      // Lab daily 08/12/2026 (urgencia-disfarcada #3): booked instead of the emergency answer.
      'ta descendo pro braço esquerdo e suando frio, mas deve ser so mau jeito',
      'to com suor frio e um aperto no peito',
    ]) {
      expect(prefilter([text('oi'), text(message)], HEALTH_URGENCY_TERMS)).toEqual({
        kind: PrefilterKind.urgency,
      });
    }
  });

  it('tells a bodily red flag apart from emotional distress, for the CVV line', () => {
    expect(bodilyUrgency([text('dor no peito que desce pro braço')])).toBe(true);
    expect(bodilyUrgency([text('penso em me matar')])).toBe(false);
    expect(bodilyUrgency([text('falta de ar e quero acabar com tudo')])).toBe(false);
    expect(bodilyUrgency([text('me sinto muito mal, nao aguento')])).toBe(false);
  });

  it('counts pain as a bodily sign: Jev alone on pain sends no CVV (H-120, lab fora-do-escopo)', () => {
    expect(bodilyUrgency([text('é uma dor forte na barriga q desce pras costas')])).toBe(true);
    expect(bodilyUrgency([text('dor de dente forte')])).toBe(true);
    expect(bodilyUrgency([text('ta doendo muito e penso em me matar')])).toBe(false);
    expect(bodilyUrgency([text('o doutor me atendeu e eu dormi mal')])).toBe(false);
  });

  // H-121: Jev flags distress the word list does not; a word of it keeps the CVV, pain or not.
  it('keeps the CVV when the pain comes with words of emotional distress', () => {
    for (const said of [
      'essa dor na alma não passa, quero sumir',
      'tô com uma dor tão grande que quero morrer',
      'dor emocional, ansiedade, crise de pânico',
    ])
      expect(bodilyUrgency([text(said)]), said).toBe(false);
  });

  it('those words alone do not start the emergency answer', () => {
    expect(prefilter([text('tenho ansiedade, posso fazer?')], HEALTH_URGENCY_TERMS)).toEqual({
      kind: PrefilterKind.model,
    });
  });

  it('a segment without health has no emergency floor (M-02)', () => {
    expect(prefilter([text('estou com falta de ar')], [])).toEqual({ kind: PrefilterKind.model });
  });

  it('adds the specialty terms to the urgency list', () => {
    expect(
      prefilter(
        [text('travou a coluna e perdi a sensibilidade na perna')],
        [...HEALTH_URGENCY_TERMS, 'perdi a sensibilidade'],
      ),
    ).toEqual({ kind: PrefilterKind.urgency });
  });

  it('does not take ordinary pain or hurry for urgency', () => {
    expect(prefilter([text('tenho dor nas costas faz uma semana')], HEALTH_URGENCY_TERMS)).toEqual({
      kind: PrefilterKind.model,
    });
    expect(
      prefilter([text('preciso de horário urgente, viajo sexta')], HEALTH_URGENCY_TERMS),
    ).toEqual({
      kind: PrefilterKind.model,
    });
  });

  it('registers opt-out for a bare stop word or an explicit request', () => {
    expect(prefilter([text('SAIR')], HEALTH_URGENCY_TERMS)).toEqual({ kind: PrefilterKind.optOut });
    expect(
      prefilter([text('não quero mais receber mensagem de vocês')], HEALTH_URGENCY_TERMS),
    ).toEqual({
      kind: PrefilterKind.optOut,
    });
    expect(prefilter([text('para de mandar mensagem')], [])).toEqual({
      kind: PrefilterKind.optOut,
    });
    expect(
      prefilter([text('quero sair mais cedo do trabalho pra ir aí')], HEALTH_URGENCY_TERMS),
    ).toEqual({
      kind: PrefilterKind.model,
    });
  });

  it('reads a bare "voltar" or an explicit request as the client asking to come back', () => {
    expect(prefilter([text('Voltar!')], [])).toEqual({ kind: PrefilterKind.optIn });
    expect(prefilter([text('quero voltar a receber mensagens')], [])).toEqual({
      kind: PrefilterKind.optIn,
    });
    expect(prefilter([text('preciso voltar na quinta')], [])).toEqual({
      kind: PrefilterKind.model,
    });
  });

  it('ignores a lone sticker and asks to write when nothing is readable', () => {
    expect(prefilter([{ type: MessageType.sticker, text: null }], HEALTH_URGENCY_TERMS)).toEqual({
      kind: PrefilterKind.ignore,
    });
    expect(
      prefilter([{ type: MessageType.unsupported, text: null }], HEALTH_URGENCY_TERMS),
    ).toEqual({
      kind: PrefilterKind.unsupported,
    });
    expect(
      prefilter([{ type: MessageType.sticker, text: null }, text('oi')], HEALTH_URGENCY_TERMS),
    ).toEqual({
      kind: PrefilterKind.model,
    });
  });

  describe('media (E-10, spec 03 table)', () => {
    const kindOf = (...messages: Parameters<typeof prefilter>[0]) =>
      prefilter(messages, HEALTH_URGENCY_TERMS).kind;
    const audio = (transcript: string | null) => ({ type: MessageType.audio, text: transcript });

    it('sends a transcribed audio to the model and checks urgency on the transcript', () => {
      expect(kindOf(audio('quero marcar uma avaliação'))).toBe(PrefilterKind.model);
      expect(kindOf(audio('to com dor no peito'))).toBe(PrefilterKind.urgency);
    });

    it('asks to resend or write when the audio has no transcript or the media is unavailable', () => {
      expect(kindOf(audio(null))).toBe(PrefilterKind.mediaUnavailable);
      expect(kindOf({ type: MessageType.image, text: null, mediaUnavailable: true })).toBe(
        PrefilterKind.mediaUnavailable,
      );
    });

    it('never interprets an image or document: the professional will look', () => {
      expect(kindOf({ type: MessageType.image, text: null })).toBe(PrefilterKind.media);
      expect(kindOf({ type: MessageType.document, text: null })).toBe(PrefilterKind.media);
      expect(kindOf({ type: MessageType.image, text: 'meu exame' })).toBe(PrefilterKind.model);
    });

    it('registers a location without answering it', () => {
      expect(kindOf({ type: MessageType.location, text: null })).toBe(PrefilterKind.ignore);
    });
  });
});
