# Prontidão para operação — 30/11/2026

**Base:** `main` em `f0339e4`; SaaS Foundry em `77615d9` (PR #17).
**Escopo:** código, testes locais com dados fictícios, documentos do projeto. Nenhum banco de produção, conversa de paciente, credencial ou conta de provedor foi acessado. Nenhuma mensagem enviada.

## Conclusão

O IA Chat está pronto para **operar o Foundry** (validação automática, registro, pipeline comercial, rotina semanal). **Não está pronto para o piloto com paciente real**: faltam contas externas (Meta, Google) e três decisões do dono. Nenhum bloqueador restante é de código que possa ser feito sem essas decisões.

## Bloqueadores P0

| Item | Diagnóstico | Evidência | Correção | Testes | Status |
|---|---|---|---|---|---|
| Validação do Foundry na CI | CI verde escondia `evidence.yaml` fora do schema (3 claims com `revalidate_on` em texto) e não comparava datas do registro com o git | `foundry check` em Saas-Foundry PR #17 | ledger corrigido; `DESIGN.md` e `docs/spec/README.md` revisados no registro; workflow usa `check` com `--base` em PR e `--strict` semanal | `check .` local: PASS | Implementado, aguardando validação (CI desta PR e merge do PR #17) |
| M-05 Permissões | rotas de Clientes e Resultados abertas a qualquer membro | PR #124 | permissões `customers` e `results`; recepção lê e atualiza clientes, não exporta, não vê Resultados | `customers-roles.test.ts` local: passa | Implementado, aguardando validação (painel ainda mostra atalho de Resultados à recepção; correção em andamento no mesmo PR) |
| M-07 Reconciliação | 3 números divergiam da spec 11: histórico importado na primeira resposta e no denominador; contato sem mensagem contado como conversa nova; tomada manual contada como transferência | PR #125 | regras corrigidas em `results-sql.ts` | `results-reconciliation.test.ts` 4/4 local (3/4 falhavam antes); isolamento entre consultórios e virada de mês | Implementado, aguardando validação. Métricas 2, 4, 7, 11, 15 ainda fora da tela: **pendente de decisão** |
| SMB-01 Navegador | passada em 360 px e 1280 px nunca registrada | PR #127, `docs/qa/smb-01/` (24 capturas) | Início, Clientes e Resultados nos quatro estados da RN-53 (carregando, vazio, erro, com dados); nome longo de cliente estourava a linha a 360 px, corrigido em `customer-row.tsx` | 24/24 combinações com captura; sem rolagem horizontal; alvos de toque ≥ 44 px a 360 px; denominadores visíveis | Implementado, aguardando validação (merge do PR #127). Feita só com o papel de dono |
| Dependências externas | adaptadores existem e ficam desligados sem credencial | tabela abaixo | nenhuma no código | — | Pendente de dependência externa |
| Privacidade e LGPD | ver seção abaixo | `docs/legal/README.md`, `TASKS.md` | — | — | Pendente de dependência externa (jurídico) |

## Dependências externas

| Dependência | Código | Sem credencial | Falta (ação externa) | Classe |
|---|---|---|---|---|
| Meta WhatsApp Cloud API | `packages/channels/src/cloud-api/*`, `apps/api/src/webhooks/whatsapp.ts` | conexão oficial desligada | conta Business, verificação (CNPJ), permissões, número de teste, coexistência (E-00b) | código pronto; precisa de ação externa |
| Conexão por QR (WAHA) | `packages/channels/src/waha/*` | desligada | dia de teste com celular real; sessão criptografada em repouso (RF-29) ainda aberta | **código incompleto** |
| Google OAuth e Agenda | `packages/core/src/calendar/*`, `apps/api/src/calendar/*` | Agenda e login Google desligados | projeto, tela de consentimento, pedido de verificação (E-00c); até lá só usuários de teste | código pronto; precisa de ação externa |
| Asaas | `apps/api/src/billing/*`, `apps/worker/src/billing/*` | cobrança desligada, nada é cobrado | conta com CNPJ e sandbox (E-00d) | código pronto; precisa de ação externa |
| Mercado Pago | nenhum | — | app OAuth (E-00d); sinal por Pix com chave manual (H-52) já cobre o piloto | não iniciado; não bloqueia |
| Resend | `apps/api/src/email/*` | **API não sobe em produção sem a chave**; em dev vai para log | chave de produção | código pronto; precisa de ação externa |
| Provedores de IA (Vercel AI Gateway) | `packages/ai/src/*` | turnos não são processados | chaves (E-00g), créditos para avaliação | código pronto; precisa de ação externa |
| Sentry, Axiom, Langfuse | `packages/observability/*` | sem efeito, log em stdout | contas e região (E-00g, E-00e) | código pronto; precisa de ação externa |
| Cloudflare R2 | `packages/core/src/media/store.ts` | mídia desligada | conta e bucket (E-00g) | código pronto; precisa de ação externa |

Gates do piloto ainda abertos em `TASKS.md`: conectar o número real e receber mensagem por webhook; alerta de urgência no celular do piloto antes do primeiro paciente real (`:375`); uma pessoa de fora ativa a conta sem ajuda (`:325`).

## Privacidade e LGPD

| Item | Situação |
|---|---|
| Retenção de `messages.text` (H-34) | rotina existe (`apps/worker/src/retention/messages.ts`, 90 dias); a caixa em `TASKS.md:358` segue aberta porque o prazo final depende do jurídico e a exclusão a pedido do titular não foi verificada |
| Cláusulas-padrão ANPD | abertas para cada suboperador fora do Brasil (E-00e) |
| Documentos jurídicos | versão 1.0 aprovada pelo dono sem advogado; marcadores `[PROVEDOR DE HOSPEDAGEM]`, `[PROVEDOR DE E-MAIL]`, `[LOCAL DO PROVEDOR]` em `suboperadores.md` |
| Segmentos de saúde (H-29) | política sem trava no código; tratar como gate de processo até o parecer e a consulta à Meta |
| Termo da conexão QR (RF-27) | texto existe; trava no produto aberta |
| Separação B2B × paciente | pipeline do Foundry rejeita campos pessoais e texto livre; nenhum dado de paciente entrou no Foundry |

## Funil e métricas

Mapa completo em `.foundry/funnel-events.md`. Resumo: dá para acompanhar convite → configuração → WhatsApp e Agenda → primeira resposta → primeiro agendamento → teste → pago → cancelamento com dados que já existem. Faltam visitante, origem do lead depois da lista de espera, motivo de cancelamento e suporte. Quatro decisões do dono (F-1 a F-4) estão listadas lá. Nenhum fornecedor de analytics foi adicionado.

## Pipeline comercial

`.foundry/revenue/pipeline.yaml` está vazio de propósito e pronto para uso real: origem (`source_channel`), problema, solução atual e objeções em tags, interesse, data da demonstração, preço discutido e motivo do resultado. `check` bloqueia nome de pessoa, telefone, e-mail, texto livre e prospecto em etapa de contato sem permissão explícita. Nenhum prospecto fictício foi criado.

Primeira coorte: até 10 prospectos vindos de indicação do piloto e demonstração ao vivo, com permissão antes de qualquer contato (EXP-REFERRAL-01, proposto).

## Rotina semanal (30 minutos, segunda)

Entrada automática: execução semanal `check --strict` e o resumo de `revenue report` e `improve report` no GitHub Actions.

1. **Métricas (10 min):** pipeline por origem e etapa; consultórios por passo da configuração (tela do operador); primeira resposta e primeiro agendamento por consultório novo.
2. **Problemas (5 min):** erros no Sentry e perguntas sem resposta (contagem, sem conteúdo); objeções novas no pipeline.
3. **Experimento (5 min):** no máximo um em andamento; decidir continuar, parar ou concluir com resultado.
4. **Custos (5 min):** uso de IA e mensagens por consultório (`usage_counters`, `ai_usage`) contra o preço do plano.
5. **Registro (5 min):** artefatos vencidos apontados pelo `--strict`; atualizar `state.yaml` com uma próxima ação e dono.

Parar ou revisar a rotina se em duas semanas seguidas nada mudar de decisão por causa dela.

## Próximas ações

| # | Ação | Dono | Bloqueia |
|---|---|---|---|
| 1 | Meta: conta Business, verificação, número de teste (E-00b) | dono | piloto |
| 2 | Google: tela de consentimento e pedido de verificação (E-00c) | dono | Agenda no piloto |
| 3 | Revisar e mergear Saas-Foundry #17, depois esta PR; refazer o pin | dono | validação |
| 4 | Revisar PR #124 (política da recepção) e #125 (métricas faltantes) | dono | M-05, M-07 |
| 5 | Decidir F-1 (ativação) | dono | medição de ativação |
| 6 | Registrar os primeiros prospectos reais no pipeline | dono | aprendizado comercial |
