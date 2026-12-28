import { describe, expect, it } from 'vitest';
import { lacksDocument, withDocument } from './charge-document';
import { afterApply } from './chat-model';
import type { ProposedChange } from './config-chat-api';

const proposed = (kind: string, contactId: string): ProposedChange => ({
  change: { kind, contactId },
  title: `${kind} ${contactId}`,
  before: '',
  after: '',
  link: { label: '', to: '' },
});

describe('the CPF of a charge (H-289)', () => {
  it('goes along with its own client, digits only, and holds "Aplicar" until complete', () => {
    const charge = proposed('charge_add', 'ana');
    expect(lacksDocument(withDocument(charge, {}))).toBe(true);
    expect(lacksDocument(withDocument(charge, { bia: '111.444.777-35' }))).toBe(true);
    const ready = withDocument(charge, { ana: '111.444.777-35' });
    expect(ready).toEqual({ ...charge.change, patientDocument: '11144477735' });
    expect(lacksDocument(ready)).toBe(false);
  });

  it('no other change asks for one', () => {
    const reply = proposed('talk_reply', 'ana');
    expect(withDocument(reply, {})).toBe(reply.change);
    expect(lacksDocument(reply.change)).toBe(false);
  });
});

describe('"Aplicar" that stops half-way (H-289)', () => {
  it('settles what went in and names the rest as left out', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => proposed('talk_reply', id));
    if (!a || !b || !c) throw new Error('fixture');
    expect(afterApply({ picked: [a, b], skipped: [c] }, 1)).toEqual({
      picked: [a],
      skipped: [c, b],
    });
  });
});
