import { Identity } from '@app/ai';
import { afterAll, describe, expect, it } from 'vitest';
import { AgentCopy, DoorPlace, VisitNotice } from '@app/agent';
import {
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  notePersonalSuggestion,
} from '@app/db';
import { buildNotice, NotifyReason } from '../notify/reasons.ts';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';
import { doorPlace, saysAtTheDoor } from './arrival.ts';
import { loadAgentInput } from './context.ts';
import { onlyFarewell } from './farewell.ts';
import { whatsappText } from './reply-text.ts';
import { agoLabel, relativeSlots, saidLine } from './said-when.ts';

// H-302: the three mistakes of 30/12/2026, with fictitious texts.

afterAll(() => db.client.$disconnect());

const TIMEZONE = 'America/Sao_Paulo';
/** Monday, 09:00 at the clinic: the clock of agentWith. */
const NOW = new Date('2027-01-04T12:00:00Z');
const MINUTE = 60_000;
const DAY = 86_400_000;
const { patient, human, ai } = MessageAuthor;
type Scope = Awaited<ReturnType<typeof conversation>>;

async function talk(lines: [MessageAuthor, string, number][]): Promise<Scope> {
  const scope = await conversation({ patientSays: 'oi' });
  await db.withTenant(scope.tenantId, async (tx) => {
    await tx.message.deleteMany();
    const channel = await tx.channel.findFirstOrThrow();
    await tx.message.createMany({
      data: lines.map(([author, text, msAgo]) => ({
        tenantId: scope.tenantId,
        channelId: channel.id,
        conversationId: scope.conversationId,
        type: MessageType.text,
        direction: author === patient ? MessageDirection.inbound : MessageDirection.outbound,
        author,
        text,
        status: MessageStatus.received,
        createdAt: new Date(NOW.getTime() - msAgo),
      })),
    });
  });
  return scope;
}

describe('the day of each message', () => {
  it('reaches the model, and stays out of what the checks read', async () => {
    const scope = await talk([
      [patient, 'Pode ser amanhã 13h', DAY],
      [human, 'Marcado', DAY - MINUTE],
      [ai, 'Combinado!', DAY - 2 * MINUTE],
      [patient, 'Vou precisar cancelar', 0],
    ]);
    const input = await db.withTenant(scope.tenantId, (tx) =>
      loadAgentInput(tx, scope.conversationId, NOW),
    );
    expect(input.datedHistory?.map(({ content }) => content)).toEqual([
      '[ontem, domingo, 03/01, 09:00; "amanhã" aqui é hoje] Pode ser amanhã 13h',
      '[ontem, domingo, 03/01, 09:01] [o profissional respondeu] Marcado',
      'Combinado!',
      '[hoje, segunda-feira, 04/01, 09:00] Vou precisar cancelar',
    ]);
    expect(JSON.stringify(input.history)).not.toContain('ontem');

    const { model, prompts } = scripted([{ text: 'Sem problema.' }]);
    await agentWith(model)(turnOf(scope, ['Vou precisar cancelar']));
    expect(JSON.stringify(prompts[0])).toContain('aqui é hoje] Pode ser amanhã 13h');
  });

  it('counts days by the clinic clock, and a copied mark never goes out', () => {
    const clock = { now: new Date('2027-01-04T03:30:00Z'), timezone: TIMEZONE }; // 00:30
    expect(agoLabel(new Date('2027-01-04T02:30:00Z'), clock)).toBe('ontem'); // 23:30
    expect(agoLabel(new Date('2026-12-30T12:00:00Z'), clock)).toBe('há 5 dias');
    expect(whatsappText('[hoje, segunda-feira, 04/01, 09:00] [o profissional respondeu] Oi')).toBe(
      'Oi',
    );
  });
});

it('works out what the old "amanhã" is now', () => {
  const clock = { now: NOW, timezone: TIMEZONE };
  const said = (text: string, days: number) =>
    saidLine(text, new Date(NOW.getTime() - days * DAY), clock).split(']')[0];
  expect(said('Marcado manana as 13', 1)).toBe('[dito ontem; "amanhã" aqui é hoje');
  expect(said('depois de amanhã às 9h', 1)).toBe('[dito ontem; "depois de amanhã" aqui é amanhã');
  expect(said('hoje não, amanhã', 1)).toBe(
    '[dito ontem; "amanhã" aqui é hoje; "hoje" aqui é ontem',
  );
  expect(said('amanhã', 9)).toBe('[dito há 9 dias; "amanhã" aqui é há 8 dias');
  expect(said('de manhã, amanhã', 0)).toBe('[dito hoje');
});

it('a right answer with the date is not blocked, a wrong one is', async () => {
  const scope = await talk([
    [ai, 'Tenho amanhã às 11h ou 13h.', DAY],
    [patient, 'Que dia ficou mesmo?', 0],
  ]);
  const says = async (text: string) => {
    const { model } = scripted([{ text }, { text }]);
    return agentWith(model)(turnOf(scope, ['Que dia ficou mesmo?']));
  };
  expect((await says('Ficou hoje, 04/01, às 13h.'))?.validationBlocked).toBeUndefined();
  expect((await says('Ficou amanhã, 05/01, às 13h.'))?.validationBlocked).toBe(true);
  expect(relativeSlots('Hoje às 16h ou amanhã às 9h', NOW, TIMEZONE)).toEqual([
    '04/01 16:00',
    '05/01 09:00',
  ]);
});

describe('already inside, or rang', () => {
  it.each([
    'Entrei aqui pelo portão de pedestre',
    'Toquei a campainha',
    'ninguém atende',
    'não acho a campainha',
    'já tô dentro',
  ])('after arriving: %s', (text) => {
    expect(saysAtTheDoor(text, true)).toBe(true);
  });
  it.each(['Onde toco a campainha?', 'não toquei ainda', 'Tá', 'Obrigada!'])(
    'not at the door: %s',
    (text) => {
      expect(saysAtTheDoor(text, true)).toBe(false);
    },
  );
  it('"entrei" alone, without having arrived, is something else', () => {
    expect(saysAtTheDoor('entrei no site e não achei o preço', false)).toBe(false);
  });

  it.each([
    ['Entrei pelo portão', DoorPlace.inside],
    ['entrei mas não acho a sala', DoorPlace.inside],
    ['Toquei a campainha e não consigo entrar', DoorPlace.entrance],
    ['ninguém atende', DoorPlace.entrance],
    ['não acho a campainha', DoorPlace.lost],
    ['ainda não entrei, não encontro o portão', DoorPlace.lost],
  ])('where the person is: %s', (text, place) => {
    expect(doorPlace(text)).toBe(place);
  });

  it('says what to do and who comes, in the voice the professional chose', () => {
    const door = {
      identity: Identity.assistant,
      name: 'Dra. Ana Souza',
      arrival: 'Campainha no pilar',
      notified: true,
      place: DoorPlace.lost,
    };
    const told = 'Vou avisar Ana agora que você está aqui.';
    const lost =
      'Certo! Para entrar: Campainha no pilar. Aguarde em frente ao endereço, por favor.';
    expect(AgentCopy.atTheDoor(door)).toBe(`${lost} ${told}`);
    expect(AgentCopy.atTheDoor({ ...door, notified: false })).not.toContain('Vou avisar');
    const asProfessional = { ...door, identity: Identity.professional };
    expect(AgentCopy.atTheDoor({ ...asProfessional, place: DoorPlace.inside })).toBe(
      'Certo! Pode aguardar aí dentro, perto da entrada. Assim que eu puder, te atendo.',
    );
    expect(AgentCopy.atTheDoor(asProfessional)).not.toMatch(/Ana|avisar/);
  });

  it('calls the professional at once, without the model and without the instruction', async () => {
    const said = 'Entrei pelo portão de pedestre';
    const scope = await talk([
      [patient, 'Cheguei aqui', 2 * MINUTE],
      [ai, 'É só tocar a campainha.', MINUTE],
      [patient, said, 0],
    ]);
    const { model, prompts } = scripted([]);
    const reply = await agentWith(model)(turnOf(scope, [said]));
    expect(prompts).toHaveLength(0);
    expect(reply).toMatchObject({ handoff: true, visitNotice: VisitNotice.waiting });
    expect(reply?.text).not.toContain('campainha');
    expect(reply?.text).toContain('Pode aguardar aí dentro');
    expect(buildNotice(NotifyReason.clientWaiting, scope.conversationId).urgent).toBe(true);
  });

  it('yesterday’s arrival does not count', async () => {
    const said = 'entrei no site';
    const scope = await talk([
      [patient, 'Cheguei', DAY],
      [patient, said, 0],
    ]);
    const { model } = scripted([{ text: 'Posso ajudar?' }]);
    expect((await agentWith(model)(turnOf(scope, [said])))?.handoff).toBe(false);
  });
});

const ROBOT = [
  'Obrigado pelo retorno, Fulano. Se precisar de algo da negociação, estou aqui para ajudar.\nTenha um ótimo dia!',
  'Obrigado! Quando quiser retomar, é só me chamar.\nEstou aqui para ajudar no que precisar. Até mais!',
  'Fulano, agradeço a sua atenção. Sempre que precisar, estarei por aqui para ajudar.',
  'Fulano, fico à disposição para ajudar quando precisar com sua negociação.',
  'Pode contar comigo.\nTenha um bom dia!',
];

describe('goodbyes of a robot', () => {
  it.each(ROBOT)('only a goodbye: %s', (text) => {
    expect(onlyFarewell(text)).toBe(true);
  });
  it.each([
    'Obrigado! Quero marcar amanhã',
    'Bom dia, tudo bem?',
    'Estou com dor',
    'Obrigado. Chego em 5 minutos',
    '',
  ])('still answered: %s', (text) => {
    expect(onlyFarewell(text)).toBe(false);
  });

  it('gets no answer once it looked personal; anybody else does', async () => {
    const [bye = ''] = ROBOT;
    const scope = await conversation({ patientSays: bye });
    const answer = () => agentWith(scripted([{ text: 'Até mais!' }]).model)(turnOf(scope, [bye]));
    expect((await answer())?.text).toContain('Até mais!');
    await db.withTenant(scope.tenantId, (tx) => notePersonalSuggestion(tx, scope));
    expect(await answer()).toBeNull();
  });
});
