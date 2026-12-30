import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ClientScores } from './client-scores';

// H-299: the operator reads the average, then the worst conversations with the reason.

const DAY = '2027-01-10';
const CLIENT = { tenantId: 'tenant', name: 'Consultório (fictício)' };

describe('conversation scores', () => {
  it('shows the last day and why a conversation scored low', () => {
    const html = renderToStaticMarkup(
      <ClientScores
        {...CLIENT}
        scores={{
          days: [{ day: DAY, conversations: 4, average: 8.25 }],
          worst: [{ conversationId: 'c1', day: DAY, score: 3, problems: ['ignored', 'upset'] }],
        }}
      />,
    );
    expect(html).toContain('Em 10/01: média 8,3 em 4 conversas');
    expect(html).toContain('pergunta sem resposta, cliente insatisfeito');
    expect(html).toContain('Abrir conversa');
  });

  it('says when there is nothing yet', () => {
    const html = renderToStaticMarkup(
      <ClientScores {...CLIENT} scores={{ days: [], worst: [] }} />,
    );
    expect(html).toContain('Ainda não há notas');
  });
});
