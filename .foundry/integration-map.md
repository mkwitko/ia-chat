# Mapa de integração do Foundry no IA Chat

Para cada área: quem cuida, qual documento manda, o que roda e o que depende de aprovação humana. O registro máquina-legível é `.foundry/artifacts.yaml`; este mapa é a leitura humana dele. Atualizado em 30/11/2026.

## Como pedir

No Claude Code, dentro deste repositório, peça em linguagem natural ("analise o estado do negócio", "o que impede o crescimento?", "revise esta implementação"). A skill `.claude/skills/foundry-operate` lê `state.yaml`, o registro, o ledger de evidências e o último relatório antes de responder. Não é preciso repetir contexto que já está documentado.

## Áreas

| Área                                | Dono             | Fonte de verdade                                                  | Depende de               | Skill / módulo                       | Comando                                            | Aprovação humana                                   | Validação                                            |
| ----------------------------------- | ---------------- | ----------------------------------------------------------------- | ------------------------ | ------------------------------------ | -------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------- |
| Estratégia                          | founder          | `docs/spec/11-pequenos-negocios.md`                               | —                        | founder-skill                        | `artifacts plan . --changed business-strategy`     | toda mudança                                       | revisão a cada 90 dias                               |
| ICP e comprador                     | founder          | `founder/marketing.md`                                            | estratégia               | founder-skill, revenue engine        | `revenue report .`                                 | toda mudança                                       | objeções reais no pipeline                           |
| Produto                             | product          | `PRODUCT.md`                                                      | ICP                      | foundry-operate (rota spec)          | `check .`                                          | toda mudança                                       | revisão a cada 60 dias                               |
| Design e UX                         | design           | `DESIGN.md`                                                       | ICP, produto             | impeccable                           | passada no navegador (`docs/qa/`)                  | não para ajuste aditivo                            | 360 px e 1280 px por release                         |
| Oferta e preço                      | founder          | `founder/offer.md`, `founder/pricing.md`                          | estratégia, ICP, produto | founder-skill (pricing, cfo)         | `artifacts plan . --changed positioning-and-offer` | toda mudança; envolve produto, cobrança e métricas | preço discutido e resultado no pipeline              |
| Site e conversão                    | marketing        | `docs/spec/09-site-aquisicao-suporte.md`                          | ICP, oferta, design      | marketing-skills                     | —                                                  | publicação                                         | sitemap/Search Console ainda abertos                 |
| Canais                              | marketing        | `founder/launch.md`                                               | ICP, oferta              | revenue engine                       | `revenue report .`                                 | qualquer contato externo                           | `source_channel` por lead                            |
| Vendas B2B                          | sales            | `.foundry/revenue/pipeline.yaml`                                  | ICP, oferta              | revenue engine, foundry-sales-review | `revenue report .`                                 | todo contato com prospecto                         | `check .` bloqueia dado pessoal e falta de permissão |
| Métricas e eventos                  | analytics        | `docs/spec/11-pequenos-negocios.md` + `.foundry/funnel-events.md` | ICP, produto             | analytics-instrumentation            | —                                                  | definição de ativação (F-1)                        | teste de reconciliação de Resultados (M-07)          |
| Inteligência de cliente             | customer-success | não existe ainda                                                  | métricas                 | customer-intelligence loop           | `customer-intel report .`                          | —                                                  | precisa de agregado sanitizado                       |
| Experimentos                        | founder          | `.foundry/evidence.yaml`                                          | métricas                 | continuous-improvement               | `improve report .`                                 | início de cada experimento                         | `check . --strict` semanal                           |
| Decisões e hipóteses                | founder          | `docs/spec/README.md` + decisões em `.foundry/evidence.yaml`      | —                        | todos                                | `check . --base origin/main`                       | toda mudança                                       | decisão aceita não pode ser reescrita                |
| Engenharia, segurança, multi-tenant | engenharia       | `CLAUDE.md`, `docs/spec/02`, `06`                                 | produto                  | foundry-operate (níveis de revisão)  | `pnpm check`                                       | produção, segredos, cobrança                       | CI `ci.yml` + testes de isolamento e papéis          |
| Jurídico e LGPD                     | founder          | `docs/legal/`                                                     | produto                  | legal-and-compliance-review          | —                                                  | todo documento jurídico                            | ver relatório de prontidão                           |

## Revisão proporcional

| Mudança                                    | Quem precisa revisar                              | Nível                                                       |
| ------------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------- |
| Texto, ajuste visual pequeno               | dono do artefato                                  | rápida                                                      |
| Preço ou plano                             | negócio, produto, engenharia (cobrança), métricas | completa + aprovação do dono                                |
| Configuração guiada / onboarding           | produto, design, engenharia, analytics, suporte   | técnica + navegador                                         |
| Nova integração (Meta, Google, pagamentos) | arquitetura, segurança, LGPD, custo, UX           | completa                                                    |
| Permissões, dados, multi-tenant            | engenharia, segurança, LGPD                       | completa com testes de isolamento                           |
| Release para o piloto                      | tudo que mudou                                    | release (`check --strict`, rollback, dependências externas) |

## Validação automática

`.github/workflows/foundry-validation.yml`:

- **PR:** `foundry check . --base origin/<base>`. Falha em schema inválido, dado pessoal no pipeline, check de aceite `failed`, experimento concluído sem resultado, decisão aceita apagada ou reescrita. Avisa quando documento do dono muda sem atualizar o registro.
- **main:** `foundry check .`.
- **Segunda 08:00 e manual:** `foundry check . --strict`. Falha também em artefato vencido, evidência vencida, experimento atrasado e documento editado depois da revisão. Não bloqueia PR.

Rodar localmente (com o Foundry ao lado deste repositório):

```bash
node ../Saas-Foundry/bin/foundry.js check .
node ../Saas-Foundry/bin/foundry.js check . --strict
node ../Saas-Foundry/bin/foundry.js revenue report .
node ../Saas-Foundry/bin/foundry.js improve report .
```

## Ao mudar um documento do registro

1. Mude o documento.
2. Em `.foundry/artifacts.yaml`, suba `version` e atualize `updated_at` da entrada.
3. Se mudar uma decisão aceita em `.foundry/evidence.yaml`, não edite o texto: marque `superseded` e crie uma nova.
4. Rode `check . --base origin/main`.
