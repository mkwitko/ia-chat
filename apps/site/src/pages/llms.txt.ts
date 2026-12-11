import type { APIRoute } from 'astro';
import { PLANS } from '@app/core';
import { PLAN_NAMES, PLAN_ORDER } from '../lib/plans-view.ts';
import { formatBrl } from '../lib/money.ts';
import { SEO_PAGES, seoPath } from '../lib/seo-pages/index.ts';

export const GET: APIRoute = ({ site }) => {
  const url = (path: string) => new URL(path, site).href;
  const plans = PLAN_ORDER.map(
    (id) =>
      `- ${PLAN_NAMES[id]}: ${formatBrl(PLANS[id].monthlyCents)} por mês, ${String(PLANS[id].franchise)} conversas incluídas`,
  );
  const pages = SEO_PAGES.map(
    (page) => `- [${page.title}](${url(seoPath(page))}): ${page.description}`,
  );
  const body = `# Consultório Aberto

> Assistente de IA no WhatsApp para negócios que atendem com hora marcada no Brasil (beleza, saúde, bem-estar, pet, aulas): atende clientes, agenda e lembra. Não dá orientação clínica. O acesso é por convite.

## Planos (por mês, sem fidelidade)

${plans.join('\n')}

Detalhes e implantação única: ${url('/precos')}

## Páginas

${pages.join('\n')}
- [Planos e preços](${url('/precos')})
- [Segurança e privacidade](${url('/seguranca')})
- [Como testamos o assistente](${url('/como-testamos')}): conferências antes de cada mensagem, testes com conversas simuladas e o que já corrigimos
- [Demonstração](${url('/demonstracao')})
- [Calculadora de receita perdida](${url('/calculadora')})
- [Diagnóstico gratuito pela conversa do WhatsApp (lido só no navegador)](${url('/diagnostico')})
- [Para quiropraxia e acupuntura](${url('/quiropraxia-e-acupuntura')})
- [Central de ajuda](${url('/ajuda')})
- [Política de Privacidade](${url('/privacidade')})
- [Política de Cookies](${url('/cookies')})
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
