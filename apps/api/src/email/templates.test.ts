import { expect, it } from 'vitest';
import { invitationEmail } from './templates.ts';

it('names in an invitation never become a link', () => {
  const { subject, text } = invitationEmail({
    to: 'equipe@example.test',
    url: 'https://painel.example.test/convite/1',
    tenantName: 'Clínica Dr. Bento',
    inviterName: `Pague em https://golpe.example.test/x\n${'a'.repeat(100)}`,
  });
  expect(subject).toBe('Convite para Clínica Dr. Bento');
  expect(text.match(/https?:/g)).toHaveLength(1);
  expect(text).not.toContain('golpe.example');
});
