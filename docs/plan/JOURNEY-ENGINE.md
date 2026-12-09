# Motor de jornada do paciente

Plano de implementação da proposta nº 3 da revisão externa (GPT, 08/12/2026): de "chatbot que agenda" para um sistema que controla a jornada administrativa do paciente. O modelo interpreta; o código controla a jornada e só age dentro de limites verificáveis. O dono pediu tudo implementado antes de qualquer teste pago.

Este arquivo é o plano. A especificação (`docs/spec/`) continua mandando: cada etapa atualiza a spec e a tabela de hipóteses no próprio PR. As hipóteses H-124 a H-135 abaixo são **propostas**; entram em `docs/spec/README.md` no PR da etapa que as usa.

## Restrições que valem para todas as etapas

- Sinal e pagamento do paciente pausados (dono, 04/12/2026): nenhuma etapa amplia `DepositProvider`, sinal ou conciliação de pagamento do paciente. O Pix manual (H-52, H-107) fica como está.
- Nenhum dado de saúde em memória, evento, fato, métrica ou log. Eventos e fatos guardam códigos e ids, nunca texto do paciente.
- Nada se automodifica: nenhuma regra, prompt, intervalo clínico ou fato permanente nasce sozinho de conversa.
- Implementação sem chamada paga: modelo falso nos testes (como `config_text`, H-109, e `apps/api/src/simulator/fake-gateway.ts`). A medição de mudanças que tocam o prompt fica para a rodada do laboratório nas cotas grátis.
- Meta: mensagem livre só na janela de 24 h; fora dela, template aprovado. Templates novos são criados como rascunho; até a aprovação, o profissional é avisado (caminho `tellsProfessional` de `apps/worker/src/waitlist/proactive.ts`). Envio ativo só com consentimento (H-28, H-36), opt-out e `control = 'ai'`.
- LGPD: tabela nova de negócio tem `tenant_id`, RLS, linha no teste de isolamento (`packages/db/src/rls.test.ts`) e entra na exclusão do contato (`apps/worker/src/retention/erase.ts`).
- Código: arquivo até 200 linhas, sem string solta, schema por domínio em arquivo `.prisma` próprio, migration SQL à mão para RLS.

## Análise de lacunas

Legenda: **existe**, **parcial**, **falta**.

| Item | Situação | O que já existe | O que falta |
|---|---|---|---|
| 1.1 Recuperação contextual | parcial | Retomada de lead com texto único aprovado (H-44, `apps/worker/src/leads/lead-follow-up.ts`); mensagem após a primeira falta (H-42, `waitlist/no-show.ts`); reativação (H-57); alerta de retorno (H-104); estado sem texto da conversa (H-122) | Saber **onde** a jornada parou (preço, horários vistos, agendamento iniciado, cancelou, faltou, terminou pacote) e escolher a mensagem por motivo |
| 1.2 Lista de espera inteligente | parcial | Entradas com janela, oferta de 30 min para a mais antiga, uma oferta aberta por horário, expiração, sem agendamento duplicado pela constraint (H-42, `packages/db/src/agenda/slot-offers.ts`) | Preferência de período e dia na entrada; a oferta aberta **não segura** o horário contra outro paciente (a disponibilidade não lê `slot_offers`); ordem visível no painel |
| 1.3 Risco de falta com intervenção | parcial | Regra sem modelo e lembrete reforçado (H-105, `packages/core/src/reminders/risk.ts`); botões Confirmar/Remarcar (H-106) | Sinais de remarcação repetida e lembrete sem resposta; recomendação de contato humano no Início e na Agenda |
| 1.4 Copiloto de gestão | falta | Resultados (H-33, H-41, H-62), qualidade da semana (H-59), perguntas sem resposta (H-79), Configurar falando como molde de "frase → ação validada" (H-109, #254) | Catálogo fechado de perguntas respondidas por SQL; caixa de pergunta que só escolhe a consulta |
| 1.5 Ligações (Calling API) | falta | — | Não construir agora (ver "Não fazer agora") |
| 2.1 Memória operacional | parcial | Preferências do dono na ficha (`contacts.call_name`, `preferred_period`, `preferred_weekdays`, H-80); nome só por autoidentificação (H-122); consentimento em `consent_events` (H-36) | Fatos ditos pelo paciente, com origem, data de confirmação e validade; o dono continua vencendo |
| 2.2 Recibos de ação | parcial | `AgendaResult` já é união discriminada (`packages/db/src/agenda/types.ts`); trava de turno nas escritas (`apps/worker/src/agent/turn-guard.ts`); idempotência por versão do turno; uma reserva por turno (H-119, H-122); proposta no modo aprovar (H-84); estado lido do banco no turno seguinte (`packages/agent/src/committed.ts`); validação de afirmações (`reply-claims.ts`) | Tipo de recibo único (`created`, `already_exists`, `slot_unavailable`, `rejected`, `turn_changed`); releitura do estado gravado antes de dizer "agendado"; trilha de auditoria por evento |
| 2.3 Validador de configuração | parcial | Ligar exige WhatsApp e horários (H-22, H-73, `apps/api/src/onboarding/requirements.ts`); lista de pendências do Início (`checklist.ts`) | Diagnóstico de serviço sem profissional, preço zero, política escrita contra o prazo, preço da base diferente do cadastro, preparo com termo de saúde, cobrança Pix ligada sem chave |
| 2.4 Simulador com cenários | parcial | Simulador com o mesmo prompt, pré-filtros e validação, sem escrita, com fontes e comparação de formalidade (`packages/agent/src/simulator/`, `/mais/assistente/simulador`, #209) | Cenários prontos, ferramentas chamadas, "o que faria" (ferramentas com efeito em modo de ensaio) e lista do que falta configurar |
| 2.5 Satisfação e reputação | parcial | Pedido de avaliação fixo após "Compareceu", uma vez a cada 90 dias (H-48, `leads/review-request.ts`); qualidade semanal (H-59) | Pergunta de satisfação antes do link; insatisfeito vira aviso privado; padrões por contagem |
| 2.6 Protocolo de acompanhamento | parcial | Retorno por serviço configurado pelo profissional (`services.return_after_days`, H-104, `leads/return-alert.ts`); insistência clínica vai ao profissional (H-117) | Retorno ao fim de um pacote (série) com intervalo do profissional |
| 3A Estado explícito da jornada | falta | Status derivado do cliente (H-31, `PipelineStage`); horários oferecidos (`conversations.offered_slots`); agendar só horário oferecido (E-20) | Etapas da jornada com transições por evento de sistema |
| 3B Política de ferramentas | parcial | Ferramentas com escopo de tenant e contato; escrita só pela trava de turno; sem acesso genérico ao banco | Ferramenta de leitura em transação somente leitura; teste que lista as ferramentas com efeito |
| 3C Verificação pós-efeito e reconciliação | parcial | Deduplicação de webhook (`inbound_events.payload_hash`, `messages.provider_message_id` únicos); envio em partes sem repetição (H-111); `messages.reconcile`; Asaas sob trava (H-111) | Releitura pós-efeito (vai com 2.2); nova tentativa de `calendar_sync = failed` (hoje nenhuma tarefa repete) |
| 3D Proteção entre tenants | existe | `withTenant` e RLS em toda tabela de negócio, teste de isolamento; sem cache entre tenants (só cache de prompt do provedor, sem dado do tenant no bloco fixo) | Estender o teste a cada tabela nova e às leituras do contexto do agente |
| 3E Liberação controlada de modelo | parcial | Laboratório com fitas, Jev em sombra (#225), critérios de liberação (`AI-EXCELLENCE-ROADMAP.md`), rota por tarefa em `routing.ts`, `turns.model` | Versão do prompt por turno; canário por tenant (não agora) |
| 4 WhatsApp Flows | falta | Link de agendamento (H-83), anamnese por link (H-81), pré-cadastro pelo chat (H-110) | Não construir agora |
| 5 Inteligência de negócio | parcial | Resultados por período, origem, dinheiro recuperado, perguntas sem resposta; "pedidos de agendamento ainda não são medidos" (spec 10) | Abandono por etapa e motivo, interesse por serviço, conversão por etapa, agendamentos atribuídos (criador `ai`, `link`, `human`), ocupação por dia e período |

## Etapas

Ordem pela prioridade dada: P0 confiabilidade e estado da jornada; P1 validador e simulador; P1 conversão; P1 pós-atendimento. Cada etapa é um PR com a spec atualizada.

```
Grupo A (paralelo):  JOR-01  ∥  JOR-04
Grupo B (paralelo):  JOR-02  ∥  JOR-03        (depois de JOR-01)
Grupo C (paralelo):  JOR-05  ∥  JOR-06  ∥  JOR-07   (depois de JOR-02; JOR-05 e JOR-07 depois de JOR-03)
```

Arquivos compartilhados por quase todas (conflito pequeno, resolver no rebase, nunca forçar push): `packages/db/src/rls.test.ts` (uma linha de fixture por tabela), `packages/core/src/features.ts` e a migration do enum `FeatureKey` (cada etapa a sua), `packages/*/src/index.ts` (exports), `docs/spec/README.md` (linhas novas no fim).

### JOR-01 Recibos de ação, verificação pós-efeito e reconciliação (P0; 2.2, 3B, 3C, 3D, 3E mínimo)

- **Objetivo**: toda ação com efeito devolve um recibo tipado e verificado no banco antes de virar resposta.
- **Dentro**: tipo `ActionReceipt` (`created | already_exists | slot_unavailable | rejected{reason} | turn_changed`) em `packages/agent/src/receipt.ts`, montado de `AgendaResult` e da **releitura** da linha gravada (status, horário, profissional) numa transação nova; divergência vira `rejected{reason: 'not_persisted'}` e evento de operação. A saída que o modelo lê é gerada do recibo por `toToolOutput` e **fica igual à de hoje** (teste de snapshot), para não mexer no comportamento medido. Ferramentas de leitura (`consultar_horarios`, `listar_agendamentos_do_paciente`, saldos, descontos) rodam em `withTenantReadOnly` (`SET TRANSACTION READ ONLY`). Tarefa `calendar.reconcile` (a cada 15 min) repete `calendar_sync = failed`. `turns.prompt_version` (hash do bloco fixo de regras) para comparar e voltar versão.
- **Fora**: outbox genérico; conciliação de pagamento do paciente (pausado); mudança de texto das ferramentas.
- **Dados**: `appointments.calendar_attempts smallint default 0`; `turns.prompt_version text null`. Sem tabela nova.
- **Arquivos**: `packages/agent/src/receipt.ts` (novo), `apps/worker/src/agent/{appointment-tools,agenda-tools,waitlist-tool,book-once,turn-guard,tools}.ts`, `packages/db/src/tenant-context.ts`, `packages/db/src/calendar/reconcile.ts` (novo), `apps/worker/src/calendar/` (novo), `packages/db/src/queue/definitions.ts`, `apps/worker/src/agent/respond.ts` (só `prompt_version`).
- **Testes (teste primeiro)**: recibo para cada ramo, inclusive releitura divergente (`packages/agent/src/receipt.test.ts`); snapshot da saída das ferramentas inalterada; ferramenta de leitura que tenta escrever falha; toda ferramenta com efeito do conjunto passa pela trava de turno (teste que enumera `tools.ts`); reconciliação repete e para em 3 tentativas, avisando o profissional; isolamento das leituras do contexto do agente entre dois tenants.
- **Pronto quando**: `pnpm test packages/agent/src/receipt.test.ts apps/worker/src/agent apps/worker/src/calendar packages/db/src/rls.test.ts && pnpm lint && pnpm typecheck`.
- **Spec**: 02 (garantias de efeito, equivalente de outbox), 04 (portão de ações), 05 (reconciliação do Google). H-124, H-125.

### JOR-02 Jornada explícita do paciente (P0; 3A, base de 5)

- **Objetivo**: cada conversa tem uma etapa da jornada, mudada só por evento de sistema.
- **Dentro**: enum `JourneyStage` (`new_contact`, `interest`, `service_clarified`, `slots_offered`, `booking_started`, `booked`, `confirmed`, `attended`, `follow_up`) e redutor puro `nextStage(stage, event)` em `packages/core/src/journey/`. Eventos (`JourneyEventKind`): mensagem do paciente, pergunta de preço (sinal por palavra, só booleano, como H-122), horários oferecidos, agendar recusado ou proposto, recibo `created`, confirmado, compareceu, faltou, cancelou, retorno vencido. Emitidos pelo recibo (JOR-01), pela entrada, pela presença (API e varredura) e pelo cancelamento. O instantâneo fica em `conversations.journey_stage` na mesma transação do evento. Painel: etiqueta da etapa no cabeçalho da conversa e na ficha.
- **Fora**: etapa no prompt (só depois de medir no laboratório); intenção inferida por modelo.
- **Dados**: `journey.prisma` com `journey_events` (`tenant_id`, `contact_id`, `conversation_id`, `kind`, `service_id null`, `ref_id null`, `source` em `patient | assistant | professional | system`, `created_at`), RLS, índice `(tenant_id, contact_id, created_at)`; `conversations.journey_stage`, `journey_stage_at`. Apagados com o contato.
- **Arquivos**: `packages/core/src/journey/*` (novo), `packages/db/prisma/schema/journey.prisma` (novo), `packages/db/src/journey/*` (novo), `apps/worker/src/inbound/` (um emissor), `packages/agent/src/receipt.ts` (emissor), `packages/db/src/agenda/attendance.ts`, `apps/api/src/conversations/view.ts`, `apps/web/src/app/inbox/` (etiqueta).
- **Testes (teste primeiro)**: tabela de transições do redutor, evento fora de ordem não regride (`packages/core/src/journey/journey.test.ts`); evento e instantâneo na mesma transação; RLS; nada de texto nas colunas.
- **Pronto quando**: `pnpm test packages/core/src/journey packages/db/src/journey packages/db/src/rls.test.ts apps/worker/src/inbound && pnpm lint && pnpm typecheck`.
- **Spec**: 02 (modelo de dados), 03 (jornada), 10 (etiqueta). H-126.

### JOR-03 Memória operacional do paciente (P0; 2.1)

- **Objetivo**: preferências administrativas ditas pelo paciente ficam guardadas com origem e validade, sem virar memória livre.
- **Dentro**: `contact_facts` com lista fechada de tipos (`preferred_period`, `preferred_weekdays`, `service_interest`), valor validado por Zod por tipo (enum ou id, nunca texto), `source`, `confirmed_at`, `expires_at`. Ferramenta `registrar_preferencia_do_paciente` com argumentos enumerados, sob a trava de turno; só registra o que o paciente disse dele mesmo. `preferencesOf` junta: o que o dono marcou na ficha vence; fato vencido some. Ficha: "Preferências ditas pelo cliente" com origem, data e "Remover"; o dono pode confirmar (vira coluna da ficha).
- **Fora**: fato sensível (não existe o tipo); nome (H-122), consentimento (H-36) e canal (só WhatsApp) continuam onde estão; extração automática de frases.
- **Dados**: `facts.prisma`, `contact_facts` com RLS, único `(tenant_id, contact_id, kind)`; apagado com o contato.
- **Arquivos**: `packages/core/src/facts/*` (novo), `packages/db/prisma/schema/facts.prisma` (novo), `packages/db/src/facts/*` (novo), `packages/agent/src/preferences.ts`, `apps/worker/src/agent/fact-tool.ts` (novo) e uma linha em `tools.ts`, `apps/api/src/customers/` (rotas), `apps/web/src/app/customers/` (ficha).
- **Testes (teste primeiro)**: tipo fora da lista e valor livre recusados; dono vence paciente; vencido ignorado; ferramenta sob trava de turno e no modo aprovar vira proposta; isolamento.
- **Pronto quando**: `pnpm test packages/core/src/facts packages/db/src/facts apps/worker/src/agent/fact-tool.test.ts apps/api/src/customers packages/db/src/rls.test.ts && pnpm lint && pnpm typecheck`.
- **Spec**: 04 (ferramentas), 06 (o que é guardado), 10 (ficha). H-127.

### JOR-04 Validador de configuração e simulador com cenários (P1; 2.3, 2.4)

- **Objetivo**: antes de ligar, o dono vê o que falta e testa a clínica dele em cenários prontos.
- **Dentro**: regras puras em `packages/core/src/setup-check/` sobre um retrato do cadastro, cada uma com código, gravidade (`blocker | warning`), texto e link para a tela que corrige. Bloqueiam a ativação: nenhum serviço visível; serviço visível sem profissional; (já existentes) WhatsApp e horários. Avisos: preço zero em serviço visível; política escrita com aviso mínimo abaixo de 24 h; valor em R$ na base de conhecimento que não bate com serviço, pacote ou desconto; preparo com termo de saúde (lista de H-79); cobrança Pix ligada sem chave; Google conectado com erro; primeira consulta sem regra quando a área pede. `GET /api/setup/check`; cartão no Início e na tela de ativação. Simulador: 7 cenários fixos (paciente novo pergunta preço, remarcar, 5 mensagens seguidas, muda de ideia, pedido clínico, quer falar com humano, tenta extrair instrução), rodados turno a turno pelo mesmo `simulateTurn`, cada turno no limite atual; ferramentas com efeito em ensaio (`packages/agent/src/simulator/dry-tools.ts`, validam e devolvem `proposalLabel` sem escrever); a resposta mostra ferramentas chamadas, "Faria: …" e as pendências do validador.
- **Fora**: comparação de horários com o Google por chamada externa no validador; contradição semântica da base por modelo.
- **Dados**: nenhum.
- **Arquivos**: `packages/core/src/setup-check/*` (novo), `apps/api/src/setup/setup-check-routes.ts` (novo), `apps/api/src/onboarding/requirements.ts`, `packages/agent/src/simulator/*`, `apps/api/src/simulator/*`, `apps/web/src/app/` simulador e cartão do Início.
- **Testes (teste primeiro)**: cada regra com caso positivo e negativo (`packages/core/src/setup-check/setup-check.test.ts`); ativação recusada com bloqueio; simulador com cenário e gateway falso não escreve nada (contagem de linhas antes e depois) e lista a ação proposta.
- **Pronto quando**: `pnpm test packages/core/src/setup-check apps/api/src/setup apps/api/src/onboarding apps/api/src/simulator packages/agent/src/simulator && pnpm lint && pnpm typecheck`.
- **Spec**: 10 (Início, Simulador, ativação), 04 (simulador). H-128, H-129.

### JOR-05 Recuperação contextual e lista de espera inteligente (P1; 1.1, 1.2)

- **Objetivo**: quem parou recebe a mensagem certa para onde parou; a vaga liberada vai para quem a aceita, em ordem, sem dois pacientes no mesmo horário.
- **Dentro**: motivo da parada (`RecoveryReason`: `asked_price`, `slots_not_chosen`, `booking_unfinished`, `cancelled`, `no_show`, `package_finished`) lido da etapa da jornada (JOR-02) e do banco; um texto por motivo, aprovado pelo dono ao salvar (como H-44); a varredura atual de retomada passa a escolher o texto pelo motivo, com as mesmas portas. Lista de espera: período e dias aceitos na entrada (argumentos de `entrar_lista_de_espera` ou fatos da JOR-03); oferta aberta **segura** o horário: disponibilidade, `bookAppointment` e o link de agendamento tratam o horário como ocupado para outro contato até a oferta vencer; ordem (mais antiga primeiro) visível no painel da lista de espera. Rascunhos de template `retomada_*` (MARKETING) no catálogo.
- **Fora**: horários concretos dentro da mensagem ativa (ficam velhos; o assistente oferece na resposta); envio fora da janela sem template aprovado.
- **Dados**: `slot_waitlist_entries.periods DayPeriod[]`, `weekdays smallint[]`; `tenants.recovery_texts jsonb` (por motivo); livro de envio reaproveita `scheduled_messages` com `kind = recovery` e o motivo.
- **Arquivos**: `packages/core/src/recovery/*` (novo), `apps/worker/src/leads/lead-follow-up.ts`, `apps/worker/src/leads/recovery.ts` (novo), `packages/db/src/agenda/{slot-offers,waitlist,availability,appointments}.ts`, `packages/db/prisma/schema/waitlist.prisma`, `apps/worker/src/agent/waitlist-tool.ts`, `apps/api/src/` rotas de retomada e lista, `apps/web/src/app/` retomada e lista de espera.
- **Testes (teste primeiro)**: motivo por etapa; uma mensagem por motivo e contato a cada 90 dias; fora da janela avisa o profissional; outro contato não reserva horário com oferta aberta, o dono da oferta reserva; oferta vencida libera e passa à próxima entrada compatível com período e dia.
- **Pronto quando**: `pnpm test packages/core/src/recovery apps/worker/src/leads apps/worker/src/waitlist packages/db/src/agenda && pnpm lint && pnpm typecheck`.
- **Spec**: 03 (envio ativo), 05 (lista de espera), 10, 11. H-130, H-131.

### JOR-06 Copiloto de gestão, inteligência de negócio e risco de falta (P1; 1.3, 1.4, 5)

- **Objetivo**: o profissional pergunta e recebe número do banco; vê quem vale confirmar por contato humano.
- **Dentro**: catálogo fechado `InsightQuery` em `packages/db/src/insights/` (aguardam retorno; perguntaram preço e não agendaram; horários vazios na próxima semana; agendamentos por origem e criador; abandono por etapa; perguntas sem resposta; ocupação por dia e período; interesse por serviço; conversão por etapa), cada um SQL sob `withTenant` com `MIN_SAMPLE`. Tela `/resultados/perguntar`: botões com as perguntas; caixa livre que manda a frase à rota nova `insight_question` em `routing.ts` (modelo falso nos testes), que só devolve `{queryId, period}`; o texto da resposta é montado por código; não entendeu → mostra as perguntas que sabe. Resultados ganha a seção "Jornada" (abandono e conversão por etapa). Risco: `isNoShowRisk` ganha remarcação repetida (≥ 2) e lembrete sem resposta; lista "Vale confirmar por telefone" no Início e selo na Agenda, com os motivos.
- **Fora**: resposta gerada por modelo sobre conversas; cancelar ou bloquear por risco; nota numérica de risco.
- **Dados**: nenhum (lê `journey_events`, `appointments`, `contact_facts`).
- **Arquivos**: `packages/db/src/insights/*` (novo), `apps/api/src/insights/*` (novo), `packages/ai/src/routing.ts`, `packages/core/src/reminders/risk.ts`, `apps/api/src/home/home-view.ts`, `apps/api/src/results/*`, `apps/web/src/app/results/`, `apps/web/src/app/home/`.
- **Testes (teste primeiro)**: cada consulta contra dados fictícios (reconciliação como `results-reconciliation.test.ts`); id fora do catálogo é 400; frase sem correspondência não consulta nada; risco com cada sinal; risco nunca muda status do agendamento.
- **Pronto quando**: `pnpm test packages/db/src/insights apps/api/src/insights apps/api/src/results apps/api/src/home packages/core/src/reminders && pnpm lint && pnpm typecheck`.
- **Spec**: 10 (Resultados, Início, Agenda), 05 (risco), 04 (rota). H-132, H-133.

### JOR-07 Pós-atendimento: satisfação, reputação e acompanhamento (P1; 2.5, 2.6)

- **Objetivo**: depois do atendimento, perguntar como foi; insatisfeito chega só ao profissional; satisfeito pode receber o link de avaliação; retorno da série no intervalo que o profissional definiu.
- **Dentro**: recurso `satisfaction_survey` (desligado por padrão). Depois de "Compareceu", uma pergunta com três botões (Ótimo, Bom, Poderia melhorar) no canal oficial dentro da janela, texto com números no QR; resposta lida por código (id do botão ou dígito). "Poderia melhorar" → aviso privado (push e item no Início), sem link. "Ótimo" → link de avaliação pelas regras de H-48 (uma vez a cada 90 dias), sem incentivo ligado à nota. Contagens em Qualidade da semana. Pacote: `returnAfterDays` no pacote do perfil; ao fim da última sessão do `client_package`, o alerta de retorno (H-104) usa esse intervalo. Dúvida clínica na resposta segue o fluxo atual (H-117). Rascunho de template `pesquisa_satisfacao` (MARKETING).
- **Fora**: comentário livre guardado; intervalo sugerido pelo modelo; pedido de avaliação condicionado à nota fora do caminho acima.
- **Dados**: `satisfaction.prisma`, `satisfaction_responses` (`tenant_id`, `appointment_id`, `contact_id`, `score` smallint, `created_at`), RLS, único por atendimento; valor no enum `FeatureKey`.
- **Arquivos**: `packages/core/src/satisfaction/*` (novo), `packages/db/prisma/schema/satisfaction.prisma` (novo), `apps/worker/src/leads/{review-request,return-alert}.ts`, `apps/worker/src/leads/satisfaction.ts` (novo), `apps/worker/src/inbound/` (leitura do botão), `packages/core/src/profile/` (pacote), `apps/api/src/results/quality-routes.ts`, `apps/web/src/app/` recursos e qualidade.
- **Testes (teste primeiro)**: uma pergunta por atendimento; botão e dígito lidos; insatisfeito nunca recebe link; satisfeito respeita 90 dias; fora da janela sem template avisa o profissional; retorno do pacote no intervalo configurado; isolamento.
- **Pronto quando**: `pnpm test packages/core/src/satisfaction apps/worker/src/leads apps/worker/src/inbound packages/db/src/rls.test.ts && pnpm lint && pnpm typecheck`.
- **Spec**: 01 (recursos), 03 (envio ativo), 10 (Qualidade, Recursos). H-134, H-135.

## Não fazer agora

| Item | Por quê | Passo mínimo no lugar |
|---|---|---|
| 1.5 Ligações pela Calling API | Ligação iniciada pela empresa exige permissão do usuário por pedido; precisa de WebRTC ou SIP; só no canal oficial (a conexão por QR não tem); custo por minuto ainda fora de `07-custos.md`; o piloto não pediu | Nota de investigação nesta seção; rever depois do piloto com: permissão, preço no Brasil, coexistência, gravação e LGPD |
| 4 WhatsApp Flows | Só no canal oficial; exige publicar o Flow na Meta e, para dados dinâmicos, endpoint com criptografia própria; o link de agendamento (H-83), a anamnese (H-81) e o pré-cadastro (H-110) já cobrem as tarefas estruturadas | Lista interativa de horários (Fase 1 do `AI-EXCELLENCE-ROADMAP.md`) primeiro; Flows quando o piloto mostrar formulário que o chat e o link não resolvem |
| 3E canário por tenant e liberação gradual | Um consultório em piloto: não há população para canário; os critérios de liberação e o laboratório já seguram a troca | `turns.prompt_version` (JOR-01) e `turns.model` para comparar e voltar; canário quando houver 5 ou mais consultórios ativos |
| Outbox transacional genérico | As escritas já são idempotentes por versão do turno, a trava de envio grava na mesma transação e o envio em partes não repete (H-111); resta a janela mínima "enviou e não gravou" | Documentar as garantias na spec 02 (JOR-01); medir antes de construir |
| Conciliação com provedor de pagamento do paciente | Sinal e pagamento do paciente pausados (04/12/2026) | Nada; a conciliação do Asaas (nossa assinatura) já existe |
| Etapa da jornada dentro do prompt | Muda o comportamento medido | Depois da JOR-02, como mudança isolada medida no laboratório |
| Fato sensível, canal preferido, comentário livre de satisfação | Dado de saúde fora da memória; só há um canal; texto livre pode trazer saúde | Não há tipo nem coluna para isso |

## Hipóteses propostas (entram no README no PR de cada etapa)

| # | Hipótese | Padrão conservador |
|---|---|---|
| H-124 | Recibos de ação (JOR-01): o recibo é interno; o que o modelo lê não muda. Depois de gravar, a linha é relida; se não bate, nada é dito como feito, a ação conta como recusada (`not_persisted`) e segue o caminho de falha de agenda (transferência). `calendar_sync = failed` é repetido a cada 15 min, até 3 vezes; depois o profissional é avisado e o paciente nunca ouviu "confirmado" | Releitura sempre, mesmo com custo de uma consulta a mais |
| H-125 | Ferramentas de leitura rodam em transação somente leitura; a lista de ferramentas com efeito é fechada e testada; toda ferramenta com efeito passa pela trava de turno e pela proposta do modo aprovar | Nenhuma exceção por desempenho |
| H-126 | Jornada (JOR-02): nove etapas; transição só por evento de sistema (ferramenta, banco, mensagem); pergunta de preço é sinal por palavra, guardado como evento sem texto; a etapa não regride por evento fora de ordem, exceto cancelar e faltar; não entra no prompt até medir no laboratório; eventos apagados com o contato | Sem intenção inferida por modelo |
| H-127 | Memória operacional (JOR-03): só período, dias e serviço de interesse; vindo do paciente vale 180 dias, vindo do profissional não vence; o profissional vence o paciente; registrado só por ferramenta com valor enumerado quando o paciente fala de si | Nada de texto livre; nada de saúde |
| H-128 | Validador (JOR-04): bloqueiam a ativação só WhatsApp, horários, nenhum serviço visível e serviço visível sem profissional; o resto é aviso. Contradição da base só por valor em R$ e horário, por código | Consultório já ativo não é desligado por regra nova; vê o aviso |
| H-129 | Simulador com cenários (JOR-04): 7 roteiros fixos; cada turno conta no limite atual por hora e dia; ferramentas com efeito em ensaio, nada gravado; mostra o que faria | Sem cenário escrito pelo modelo |
| H-130 | Recuperação contextual (JOR-05): uma mensagem por motivo e contato a cada 90 dias, no máximo uma recuperação aberta por contato; texto por motivo aprovado pelo dono ao salvar; recurso desligado por padrão; fora da janela, aviso ao profissional até haver template aprovado | Sem horário nem preço na mensagem ativa |
| H-131 | Lista de espera (JOR-05): oferta segura o horário por 30 min contra qualquer outro agendamento (assistente, link, painel); o painel avisa antes de o profissional ocupar um horário em oferta e deixa seguir; ordem por chegada, visível; período e dia filtram | O dono do consultório sempre pode passar por cima, com aviso |
| H-132 | Risco de falta (JOR-06): regras sem modelo (primeira vez, falta anterior, mais de 7 dias de antecedência, 2 ou mais remarcações, lembrete sem resposta); o resultado é só "vale confirmar por telefone" com os motivos; nunca cancela, bloqueia ou cobra | Sem nota numérica |
| H-133 | Copiloto (JOR-06): catálogo fechado; o modelo só escolhe a pergunta e o período; resposta e número vêm do SQL; abaixo de 5 casos não há taxa; nomes só para quem tem `customers.read` | Pergunta fora do catálogo não é respondida |
| H-134 | Satisfação (JOR-07): uma pergunta por atendimento, três opções, sem texto guardado; insatisfeito vira aviso privado e não recebe link; satisfeito recebe o link pelas regras de H-48; recurso desligado por padrão; template MARKETING com aceite de marketing fora da janela | Nenhum benefício ligado à avaliação |
| H-135 | Acompanhamento (JOR-07): intervalo só do profissional (serviço, H-104, e pacote); mensagem administrativa fixa; dúvida clínica na resposta segue H-117 | O modelo nunca sugere intervalo, sessões ou tratamento |
