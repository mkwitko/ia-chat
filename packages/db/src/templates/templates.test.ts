import { randomUUID } from 'node:crypto';
import { MessageTemplates, ReturnAlertTemplate, defaultText, type TemplateKind } from '@app/core';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDb, TemplateSource, TemplateStatus, type Tx } from '../index.ts';
import { FakeGraph } from './fake-graph.ts';
import type { RemoteTemplate } from './graph.ts';
import { resolveTemplate } from './resolve.ts';
import { applyTemplateStatus } from './status.ts';
import {
  SubmitOutcome,
  SUBMIT_COOLDOWN_MS,
  cancelPendingTemplate,
  submitTemplateText,
} from './submit.ts';
import { stoppedTemplates, sweepPendingTemplates, syncDefaultTemplates } from './sync.ts';

// H-214: versioned templates. The Meta calls are a fake: no test reaches Meta.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-04T12:00:00Z');
const LATER = new Date(NOW.getTime() + SUBMIT_COOLDOWN_MS + 1);
const WABA = 'waba-1';
const OLD_BODY =
  'Agendamento confirmado: {{1}} em {{2}} às {{3}}. Local: {{4}}. Se precisar remarcar, é só avisar.';
const CONFIRMATION = MessageTemplates.confirmation.name;

let tenantId = '';
let graph = new FakeGraph();
const run = <T>(fn: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, fn);
const submit = (text: string, at = NOW, kind: TemplateKind = 'confirmation') =>
  run((tx) =>
    submitTemplateText(tx, {
      tenantId,
      wabaId: WABA,
      kind,
      text,
      source: TemplateSource.user,
      graph,
      now: at,
    }),
  );
const status = (name: string, metaStatus: string, reason?: string) =>
  run((tx) => applyTemplateStatus(tx, { tenantId, name, metaStatus, reason, now: NOW }));
const rows = (baseName: string = CONFIRMATION) =>
  run((tx) =>
    tx.messageTemplateVersion.findMany({ where: { baseName }, orderBy: { version: 'asc' } }),
  );

beforeEach(async () => {
  tenantId = (
    await db.client.tenant.create({
      data: { name: 'Modelos (fictício)', slug: `tpl-${randomUUID()}` },
    })
  ).id;
  graph = new FakeGraph();
});

describe('submitting a text', () => {
  it('creates a new versioned template and never edits the old one', async () => {
    expect(await submit('Tudo certo: {servico} em {data}, até logo.')).toBe(
      SubmitOutcome.submitted,
    );
    const [row] = await rows();
    expect(graph.created).toEqual([`${CONFIRMATION}_v2`]);
    expect(row).toMatchObject({
      version: 2,
      status: 'pending',
      active: false,
      params: ['servico', 'data'],
    });
    expect(row?.body).toBe('Tudo certo: {{1}} em {{2}}, até logo.');
  });

  it('adopts a version a failed earlier run left at Meta instead of sending it again', async () => {
    const name = `${CONFIRMATION}_v2`;
    graph.remote = [{ id: 'meta-old', name, language: 'pt_BR', status: 'PENDING', body: OLD_BODY }];
    await submit('Tudo certo: {servico} em {data}, até logo.');
    expect(graph.created).toEqual([]);
    expect((await rows())[0]).toMatchObject({
      name,
      metaTemplateId: 'meta-old',
      status: 'pending',
    });
  });

  it('creates both variants of a reminder', async () => {
    await submit('Lembrete de {servico} em {data}, esperamos você.', NOW, 'reminder');
    expect(graph.created).toEqual(['lembrete_agendamento_v2', 'lembrete_agendamento_botoes_v2']);
    // H-293: how to answer is the professional's to write, so nothing is added to the text.
    const [plain] = await rows('lembrete_agendamento');
    expect(plain?.body).toBe('Lembrete de {{1}} em {{2}}, esperamos você.');
  });

  it('refuses a second submission within the hour and while one is in review', async () => {
    await submit('Tudo certo: {servico} em {data}, até logo.');
    expect(await submit('Outro texto com {data} marcada, até logo.', LATER)).toBe(
      SubmitOutcome.pending,
    );
    await status(`${CONFIRMATION}_v2`, 'REJECTED', 'INVALID_FORMAT');
    expect(await submit('Outro texto com {data} marcada, até logo.', NOW)).toBe(
      SubmitOutcome.rateLimited,
    );
    expect(await submit('Outro texto com {data} marcada, até logo.', LATER)).toBe(
      SubmitOutcome.submitted,
    );
    expect(graph.created.at(-1)).toBe(`${CONFIRMATION}_v3`);
  });

  it('takes the first variant back when the second fails at Meta', async () => {
    graph.failOn = 'lembrete_agendamento_botoes_v2';
    await expect(
      submit('Lembrete de {servico} em {data}, esperamos você.', NOW, 'reminder'),
    ).rejects.toThrow('boom');
    expect(graph.deleted).toEqual(['lembrete_agendamento_v2']);
  });

  it('cancels a version in review', async () => {
    await submit('Tudo certo: {servico} em {data}, até logo.');
    await run((tx) =>
      cancelPendingTemplate(tx, { kind: 'confirmation', wabaId: WABA, graph, now: NOW }),
    );
    expect(graph.deleted).toEqual([`${CONFIRMATION}_v2`]);
    expect((await rows())[0]?.status).toBe(TemplateStatus.disabled);
  });
});

describe('never sends a text Meta already has (H-298)', () => {
  const FIRST = 'Tudo certo: {servico} em {data}, até logo.';
  const SECOND = 'Texto novo com {hora} marcada para você.';
  const atMeta = (name: string, body: string, metaStatus = 'APPROVED'): RemoteTemplate => ({
    id: name,
    name,
    language: 'pt_BR',
    status: metaStatus,
    body,
  });
  const customised = async () => {
    await submit(FIRST);
    await status(`${CONFIRMATION}_v2`, 'APPROVED');
    graph.created = [];
  };

  it('refuses the text of another message before calling Meta', async () => {
    graph.remote = [atMeta('outro_modelo', 'Tudo certo: {{1}}  em {{2}}, até logo.')];
    expect(await submit(FIRST)).toBe(SubmitOutcome.duplicate);
    expect(graph.created).toEqual([]);
    expect(await rows()).toEqual([]);
  });

  it('puts an older approved text back into use, even within the hour', async () => {
    await customised();
    await submit(SECOND, LATER);
    await status(`${CONFIRMATION}_v3`, 'APPROVED');
    graph.created = [];
    graph.remote = (await rows()).map(({ name, body }) => atMeta(name, body));
    expect(await submit(FIRST, LATER)).toBe(SubmitOutcome.reused);
    expect(graph.created).toEqual([]);
    expect((await rows()).filter((row) => row.active).map((row) => row.version)).toEqual([2]);
  });

  it('goes back to the default through the signup template', async () => {
    await customised();
    graph.remote = [atMeta(CONFIRMATION, MessageTemplates.confirmation.body)];
    expect(await submit(defaultText('confirmation'), LATER)).toBe(SubmitOutcome.reused);
    expect((await rows()).some((row) => row.active)).toBe(false);
  });

  it('refuses the same words with the items swapped, and a text Meta refused', async () => {
    graph.remote = [atMeta(CONFIRMATION, MessageTemplates.confirmation.body)];
    const swapped = defaultText('confirmation')
      .replace('{servico}', '{x}')
      .replace('{data}', '{servico}')
      .replace('{x}', '{data}');
    expect(await submit(swapped)).toBe(SubmitOutcome.duplicate);
    graph.remote = [atMeta('recusado', 'Tudo certo: {{1}} em {{2}}, até logo.', 'REJECTED')];
    expect(await submit(FIRST)).toBe(SubmitOutcome.duplicate);
  });
});

describe('status updates', () => {
  it('an approval switches the sending to the new version', async () => {
    await submit('Tudo certo: {servico} em {data}, até logo.');
    await status(`${CONFIRMATION}_v2`, 'APPROVED', 'NONE');
    const [row] = await rows();
    expect(row).toMatchObject({ status: 'approved', active: true });
    const sent = await run((tx) =>
      resolveTemplate(tx, {
        template: MessageTemplates.confirmation,
        params: ['x', 'y', 'z', 'w'],
        values: { servico: 'Massagem', data: '10/02/2027' },
      }),
    );
    expect(sent.template.name).toBe(`${CONFIRMATION}_v2`);
    expect(sent.params).toEqual(['Massagem', '10/02/2027']);
  });

  it('a rejection keeps the old version and stores the reason', async () => {
    await submit('Tudo certo: {servico} em {data}, até logo.');
    await status(`${CONFIRMATION}_v2`, 'APPROVED');
    await submit('Texto novo com {hora} marcada para você.', LATER);
    await status(`${CONFIRMATION}_v3`, 'REJECTED', 'PROMOTIONAL');
    const [v2, v3] = await rows();
    expect(v2).toMatchObject({ active: true, status: 'approved' });
    expect(v3).toMatchObject({ active: false, status: 'rejected', rejectionReason: 'PROMOTIONAL' });
  });

  it('keeps exactly one active and ignores a late approval of an older version', async () => {
    await submit('Tudo certo: {servico} em {data}, até logo.');
    await status(`${CONFIRMATION}_v2`, 'REJECTED', 'INVALID_FORMAT');
    await submit('Texto novo com {hora} marcada para você.', LATER);
    await status(`${CONFIRMATION}_v3`, 'APPROVED');
    await status(`${CONFIRMATION}_v2`, 'APPROVED');
    const active = (await rows()).filter((row) => row.active);
    expect(active.map((row) => row.version)).toEqual([3]);
  });

  it('a paused active version stops being used and unknown names are ignored', async () => {
    await submit('Tudo certo: {servico} em {data}, até logo.');
    await status(`${CONFIRMATION}_v2`, 'APPROVED');
    await status(`${CONFIRMATION}_v2`, 'PAUSED');
    expect((await rows())[0]).toMatchObject({ active: false, status: 'paused' });
    expect(await status('nao_existe', 'APPROVED')).toBeNull();
    expect(await status(`${CONFIRMATION}_v2`, 'FLAGGED')).toBeNull();
  });
});

describe('resolving the template to send', () => {
  it('falls back to the signup template when there is no version', async () => {
    const sent = await run((tx) =>
      resolveTemplate(tx, { template: ReturnAlertTemplate, params: ['a', 'b', 'c'], values: {} }),
    );
    expect(sent).toEqual({ template: ReturnAlertTemplate, params: ['a', 'b', 'c'] });
  });
});

describe('sweeping what is in review', () => {
  it('asks Meta and applies the answer', async () => {
    await submit('Tudo certo: {servico} em {data}, até logo.');
    graph.info = { status: 'APPROVED', reason: undefined };
    const swept = await run((tx) =>
      sweepPendingTemplates(tx, { tenantId, wabaId: WABA, graph, now: NOW }),
    );
    expect(swept).toBe(1);
    expect((await rows())[0]?.active).toBe(true);
  });
});

describe('templates Meta stopped (H-259)', () => {
  const stopped = (name: string, status: string) => {
    graph.remote = [{ id: name, name, language: 'pt_BR', status, body: OLD_BODY }];
    return run((tx) => stoppedTemplates(tx, { tenantId, wabaId: WABA, graph, now: NOW }));
  };

  it('counts a signup template only while it is the one in use', async () => {
    expect(await stopped(CONFIRMATION, 'APPROVED')).toBe(0);
    expect(await stopped('outro_modelo', 'PAUSED')).toBe(0);
    expect(await stopped(CONFIRMATION, 'PAUSED')).toBe(1);
    await submit('Tudo certo: {servico} em {data}, até logo.');
    await status(`${CONFIRMATION}_v2`, 'APPROVED');
    expect(await stopped(CONFIRMATION, 'PAUSED')).toBe(0);
    expect(await stopped(`${CONFIRMATION}_v2`, 'DISABLED')).toBe(1);
    expect((await rows())[0]).toMatchObject({ active: false, status: 'disabled' });
  });
});

describe('default sync', () => {
  const sync = () =>
    run((tx) => syncDefaultTemplates(tx, { tenantId, wabaId: WABA, graph, now: NOW }));
  const remote = (name: string, body: string): RemoteTemplate => ({
    id: name,
    name,
    language: 'pt_BR',
    status: 'APPROVED',
    body,
  });

  it('submits the new default when Meta still has the old text', async () => {
    graph.remote = [remote(CONFIRMATION, OLD_BODY)];
    expect(await sync()).toBe(1);
    expect(graph.created).toEqual([`${CONFIRMATION}_v2`]);
    expect((await rows())[0]).toMatchObject({
      source: 'system',
      body: MessageTemplates.confirmation.body,
    });
  });

  it('does nothing when Meta already has the default, or has no such template', async () => {
    graph.remote = [remote(CONFIRMATION, MessageTemplates.confirmation.body)];
    expect(await sync()).toBe(0);
    graph.remote = [];
    expect(await sync()).toBe(0);
  });

  it('never overwrites a customised template or repeats a rejected default', async () => {
    await submit('Tudo certo: {servico} em {data}, até logo.');
    await status(`${CONFIRMATION}_v2`, 'APPROVED');
    graph.remote = [remote(CONFIRMATION, OLD_BODY)];
    graph.created = [];
    expect(await sync()).toBe(0);
    expect(defaultText('confirmation')).toContain('Qualquer dúvida');
    expect(graph.created).toEqual([]);
  });

  it('does not resubmit a default Meta rejected', async () => {
    graph.remote = [remote(CONFIRMATION, OLD_BODY)];
    await sync();
    await status(`${CONFIRMATION}_v2`, 'REJECTED', 'INVALID_FORMAT');
    graph.created = [];
    expect(await sync()).toBe(0);
  });
});
