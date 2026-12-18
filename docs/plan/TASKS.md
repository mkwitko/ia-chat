# Tarefas do MVP

Detalha as etapas das fases 0 a 3 e da trilha de site de [IMPLEMENTACAO.md](IMPLEMENTACAO.md). O "pronto quando" de cada etapa está lá; aqui está o caminho até ele.

- Marque `[x]` ao concluir. Uma etapa só fecha com todas as tarefas marcadas e o "pronto quando" verificado por comando executado.
- Tarefas marcadas com **(teste primeiro)** começam pelo teste que falha.
- Fases 4 e 5 não têm tarefas aqui de propósito: serão detalhadas depois do piloto, com o que ele ensinar.
- "Spec" indica o que ler antes de começar a etapa.

## Dependências

```
E-01 → E-02 → E-03 → E-04
        E-02 → E-05
        E-02 → E-06 → E-07
E-01 → E-08 → S-01, S-02
E-03, E-05 → E-09, E-09b → E-10 → E-11 → E-12 → E-13 → E-14 → E-15 → S-03
E-04, E-08, E-12 → E-16 → E-17 → E-18 → E-18b
E-03 → E-19 → E-20 → E-21 → E-22 → E-22b → E-23
E-17, E-21 → E-24 → E-24b → S-05
E-18 → E-25 → S-04
tudo da fase 3 → E-26 → E-27 → E-28 → E-28b
```

Fase 6 (pequenos negócios, spec 11): M-01 e M-03 antes de E-22 e de qualquer envio ativo; M-02 antes de M-04 e de segundo segmento; M-06 a M-08 em andamento em paralelo.

Podem correr em paralelo: E-05 com E-06; E-08 com E-02 a E-07; E-09 com E-09b; E-19 a E-23 com E-16 a E-18b; a trilha S com o produto.

---

## Fase 0 — Desbloqueios externos

Não é código. Quem faz é você; começa já.

### E-00a Entrevista com o piloto
- [x] Fazer as 10 perguntas de `docs/spec/08-roadmap-e-aceite.md` (respondidas em 25/11/2026; ver `founder/piloto.md`)
- [ ] Pedir 10 a 15 mensagens reais dele e as perguntas mais frequentes (falta: as mensagens reais e a transcrição dos dois áudios, perguntas 10 e 12)
- [x] Registrar as respostas nas hipóteses H-01 a H-08 de `docs/spec/README.md` (H-06 segue pendente do áudio)
- [x] Combinar com ele qual conexão de WhatsApp usar no piloto, com o risco explicado (Cloud API oficial; o número do dono está conectado)

### E-00b Meta
- [ ] Criar conta Business e aplicativo; iniciar a verificação do negócio (exige CNPJ) (revisto em 15/12/2026: o aplicativo existe e o Embedded Signup está no código; falta confirmar a verificação do negócio)
- [x] Pedir as permissões `whatsapp_business_management` e `whatsapp_business_messaging` (aprovadas em 18/12/2026; pedido pelo App Review; respostas em `docs/ops/meta-app-review.md`)
- [x] Obter número de teste e enviar e receber uma mensagem por webhook (número de teste da Meta no ar desde a semana de 30/11/2026)
- [ ] Confirmar se a coexistência está disponível para a conta

### E-00c Google
- [x] Criar projeto, tela de consentimento e credenciais OAuth (em produção; ver `docs/ops/google-verificacao.md`)
- [ ] Definir o menor escopo de calendário que atende e enviar o pedido de verificação

### E-00d Pagamentos
- [x] Abrir conta Asaas com CNPJ e ativar o ambiente de testes (ativa em produção, relato do dono; Fase 0 fechada em 30/11/2026)
- [x] ~~Criar aplicativo no Mercado Pago para OAuth~~ Descartado: não recebemos dinheiro de paciente (H-154)
- [x] ~~Olhar a reputação dos dois no Reclame Aqui~~ Descartado com o Mercado Pago (H-154); o Asaas fica só para a nossa assinatura

### E-00e Jurídico
- [x] Minutas: termos de uso, aviso de privacidade, contrato de operador, lista de suboperadores (versão 1.0 aprovada pelo dono em 25/11/2026, sem advogado)
- [x] Cláusulas-padrão da ANPD com cada provedor de IA: DPAs aceitos em 07/12/2026; o aditivo ANPD fica para depois (decisão do dono, 07/12/2026: por enquanto só pequenos profissionais). Pesquisa em `docs/legal/transferencia-internacional.md`
- [x] Termo de ciência da conexão por QR code
- [x] Termo de consentimento do piloto para depoimento e uso de números

### E-00f Nome e contas
- [x] Nome: decisão do dono (09/12/2026), "Consultório Aberto" fica por enquanto, com o site genérico (H-30, H-167); revisar quando um segmento fora da saúde abrir
- [ ] Conferir marca no INPI
- [x] Registrar domínio; criar contas de GitHub, Cloudflare e e-mail transacional (consultorioaberto.com.br; e-mail pela Resend, `packages/core/src/trial/resend-sender.ts`)

### E-00g Chaves e acessos para desenvolver
Necessárias a partir de E-06. Vão num `.env` local, nunca no repositório.
- [x] Chaves de API dos provedores de IA candidatos (dois de conversa, o de juízo, o de transcrição) (pelo Vercel AI Gateway, `VERCEL_API_KEY`; Jev com `TYPESAFE_API_KEY`)
- [x] Conta Cloudflare com R2; chave do Vercel AI Gateway (em uso em produção: backup no R2, gateway de IA)
- [x] Langfuse e Sentry (chaves no `.env` local; produção: conferir `SENTRY_DSN` e `AXIOM_*` no `.env` do servidor, E-26)
- [x] ~~Assinatura do Mobbin por um trimestre, para E-08~~ Dispensada: E-08 concluída sem ela

---

## Fase 1 — Fundação

### E-01 Repositório
Spec: `CLAUDE.md`, `02-arquitetura.md`.
- [x] `git init`, pnpm workspace com `apps/{api,worker,web,site}` e `packages/{core,channels,ai,db}`
- [x] TypeScript estrito compartilhado, ESLint, Prettier, Vitest
- [x] `pnpm-workspace.yaml` (no pnpm 12 o `.npmrc` só guarda registro e autenticação): lockfile obrigatório, scripts de instalação bloqueados, idade mínima de publicação
- [x] CI: instalar, lint, tipos, testes, auditoria de dependências
- [x] `docker-compose.yml` de desenvolvimento com Postgres
- [x] `.gitignore` incluindo `.env`, `.remember/` e `.playwright-mcp/`
- [x] `.env.example` e validação de variáveis de ambiente com Zod na inicialização

### E-02 Banco e isolamento
Spec: `02-arquitetura.md` (multi-tenancy, RN-01 a RN-06).
- [x] Papéis: `app_migrator` (dono) e `app_runtime` (sem `BYPASSRLS`, não dono)
- [x] Prisma com versão fixada; pasta de migrations SQL
- [x] **(teste primeiro)** `withTenant(tenantId, fn)` com `set_config('app.tenant_id', $1, true)`
- [x] **(teste primeiro)** Teste que prova que `SET` de sessão vaza entre transações no pool e `set_config` local não
- [x] Função auxiliar que falha se uma consulta de negócio rodar fora de `withTenant`

### E-03 Schema do núcleo
Spec: `02-arquitetura.md` (modelo de dados), `03` (RF-23b).
- [x] Tabelas de tenant, profissionais, canais, serviços, disponibilidade, bloqueios, locais, base de conhecimento (usuários e vínculos vêm com o Better Auth em E-04)
- [x] Tabelas de contatos, conversas, mensagens, eventos de entrada, turnos
- [x] Tabelas de agendamentos, mensagens agendadas, pagamentos, uso de IA, contadores, auditoria, políticas de especialidade
- [x] Policy RLS e índice por `tenant_id` em todas
- [x] Índices únicos de contato por BSUID e por telefone normalizado
- [x] **(teste primeiro)** Teste gerado a partir do catálogo do banco: para cada tabela, tenant A não lê nem altera tenant B. Tabela nova sem policy quebra o teste
- [x] Dados de exemplo para desenvolvimento, todos fictícios

### E-04 Autenticação
Spec: `06-seguranca-e-lgpd.md` (RN-33, RN-34).
- [x] Better Auth com Postgres, organizações como tenant, papéis dono, profissional e recepcionista
- [x] Cadastro, login por e-mail e por Google, verificação de e-mail, recuperação de senha. Google entra quando houver credencial (E-00c); e-mail real pela Resend (`RESEND_API_KEY`); sem a chave vai para o log em desenvolvimento
- [x] Middleware do Fastify que resolve usuário, tenant e papel e abre `withTenant`
- [x] Convite de membro
- [x] **(teste primeiro)** Recepcionista não acessa cobrança nem integrações; usuário de um tenant não acessa outro

### E-05 Fila
- [x] pg-boss no worker com esquema próprio, instalado pelo papel de migração (`pnpm db:migrate`); o papel do app só cria objetos no esquema `pgboss` (partições de estatística da manutenção)
- [x] Envelope de job com `tenantId` obrigatório e entrada em `withTenant`
- [x] **(teste primeiro)** Job com atraso e chave única executa uma vez com dois workers
- [x] Política de novas tentativas e fila de falhas com alerta

### E-06 AI Gateway
Spec: `04-agentes-e-ia.md` (AI Gateway, juízos tipados).
- [x] Interface `generate`, `judge`, `transcribe` sobre o Vercel AI SDK
- [x] Tabela de roteamento `tarefa → [principal, reserva]` em configuração
- [x] Tabela de preços versionada por data e cálculo de custo
- [x] Gravação em `ai_usage` de toda chamada
- [x] **(teste primeiro)** Tetos por turno, conversa e tenant
- [x] **(teste primeiro)** Reserva em timeout, erro e limite de taxa; `judge` devolve nulo sem lançar erro
- [x] Provedores pelo Vercel AI Gateway (uma chave); Workers AI descartado
- [x] Marcação de blocos de cache e esforço de raciocínio baixo nas tarefas de conversa
- [x] Langfuse com nome e telefone mascarados

### E-07 Avaliação
Spec: `04-agentes-e-ia.md` (avaliação).
- [x] Tenant fictício com serviços, preços, agenda e base de conhecimento
- [x] Simulador de paciente com persona e objetivo
- [x] 80 casos em português cobrindo a lista da especificação
- [x] Casos rotulados para cada pergunta de juízo
- [x] Verificações automáticas por caso; nota de tom por modelo avaliador
- [x] Comando único que roda a bateria e gera relatório por modelo, com custo (`pnpm eval`, com teto `--max-usd`)
- [x] Rodar nos candidatos e registrar na especificação o modelo de conversa, o de reserva e se o Jev passou em português (escolha provisória, H-12)
- [x] Rodada final com cada caso duas vezes (`pnpm eval --models luna,haiku --repeat 2`), incluindo reservas baratas (Qwen 3.8 Flash, Mistral Small, Gemini 3.1 Flash-Lite), com aprovação do custo (30/11/2026, `docs/eval/2026-11-30-final.md`)

### E-08 Direção visual
Spec: `10-painel-e-interface.md`, `IMPLEMENTACAO.md` (painel e identidade visual).
- [x] Coletar referências por tela (Nubank/Inter e WhatsApp Business, escolha do dono; Mobbin fora por ser pago)
- [x] Definir a direção com a skill `impeccable` e gravar `DESIGN.md` (padrão da categoria; marca Consultório Aberto em `docs/brand.md`)
- [x] Tokens no Tailwind; componentes de base acessíveis (shadcn/ui sobre Radix, tema trocado pelos tokens)
- [x] Casca do painel mobile-first, instalável (PWA)
- [x] Tela de login seguindo os tokens
- [x] Sua aprovação do `DESIGN.md` e das duas telas (24/11/2026)

---

## Fase 2 — Conversa

### E-09 Adaptador oficial
Spec: `03-whatsapp-e-conversa.md` (abstração de canal, RF-20 a RF-26).
- [x] Interface `ChannelAdapter` e tipos `InboundEvent` em `packages/channels`
- [x] Rota de webhook: grava o corpo bruto em `inbound_events` e responde 200 (roteamento por `channel_routes`, trecho bruto só do próprio tenant)
- [x] **(teste primeiro)** Verificação de assinatura sobre o corpo bruto
- [x] Normalização de mensagem, eco do dono, status e estado do canal, com fixtures no formato da documentação da Meta
- [ ] Gravar payloads reais do número de teste da Meta e rodar os mesmos testes sobre eles (depende das contas da Fase 0)
- [x] **(teste primeiro)** Idempotência por `provider_message_id` (A-01, parte da mensagem; o turno único é da E-11)
- [x] **(teste primeiro)** Resolução de contato por BSUID e telefone com nono dígito (RF-23b)
- [x] Envio de texto e de template; leitura e indicador de digitação (cliente da Cloud API, testado com Graph simulado)
- [x] Atualização de status e alerta em falha de entrega
- [x] Reconciliação diária de mensagens sem status

### E-09b Adaptador por QR code
Spec: `03-whatsapp-e-conversa.md` (duas formas de conexão, motor).
- [x] Contêiner WAHA com motor GOWS na rede privada, imagem fixada por digest (ARM64 em produção, `gows-arm-2026.10.1`; perfil `qr` no Compose de desenvolvimento)
- [x] Primeiro dia: provar que chegam o eco do dono e o identificador do contato (`message.any` com `fromMe`/`source: app`; `@c.us` ou `@lid`), com payloads da documentação nos testes. Contêiner real: sessão criada, QR code lido da API, webhooks `session.status` assinados chegaram e foram gravados
- [ ] Primeiro dia com número real: ler o QR, confirmar eco do dono e `SenderAlt` do LID com payload capturado (precisa de celular)
- [x] Adaptador HTTP e rota de webhook do gateway, com autenticação entre os dois (`X-Api-Key` e HMAC-SHA512)
- [x] Fluxo de QR code no painel, com o termo de ciência (RF-27) gravado em auditoria
- [x] **(teste primeiro)** Limites de envio e bloqueio de mensagem ativa em massa (RF-28)
- [x] Alerta de sessão caída e pedido de novo QR code (RF-29): webhook e checagem a cada 5 minutos, alerta ao operador e push ao dono
- [x] A mesma suíte de contrato do E-09 passa neste adaptador
- [x] Aviso de falha em massa (RF-29b): alerta `channel_mass_failure` ao operador, que publica o aviso em `status.json`
- [x] Sessão cifrada em repouso (RF-29): WAHA Core só grava em arquivo; coberto pela cifra AES-256 em repouso que a Oracle aplica a todo boot volume (01/12/2026) (docs/ops/producao.md, seção 9)
- [x] Depois de 06/12/2026: remover `cross-spawn@7.1.2` de `minimumReleaseAgeExclude` em `pnpm-workspace.yaml` (exceção do #175) (removido em 15/12/2026)
- [x] "Visto" e "digitando" pelo canal real nos dois adaptadores, ligado no worker (`createChannelTyping`)

### E-10 Mídia e áudio
- [x] Job imediato de download para o R2, com caminho por tenant e URL assinada
- [x] Novas tentativas e estado "mídia indisponível"
- [x] Transcrição pelo AI Gateway; corte em 3 minutos com aviso
- [x] Conduta por tipo de conteúdo conforme a tabela da especificação
- [ ] Transcrição real com áudio de paciente (chamada paga, precisa de aprovação): só os testes com modelo falso rodaram

### E-11 Turnos
Spec: `03-whatsapp-e-conversa.md` (entrega natural).
- [x] **(teste primeiro)** Agrupamento: job por conversa com 6 segundos, reagendado até 20 (A-02)
- [x] **(teste primeiro)** `turn_version` incrementado por mensagem, eco e mudança de controle; turno em curso invalidado (A-03)
- [x] Registro do turno com estado, mensagens agrupadas, modelo e custo
- [x] Consumidor da fila `conversation.turn` ligado ao agente real (E-13)

### E-12 Controle humano
Spec: `03-whatsapp-e-conversa.md` (controle da conversa, RF-30 a RF-36).
- [x] **(teste primeiro)** Máquina de estados `ai` e `human` com motivos e auditoria
- [x] **(teste primeiro)** Trava de envio em transação com `select for update` (A-04)
- [x] Eco do dono muda o controle na mesma transação da mensagem
- [x] **(teste primeiro)** Em `human`, nenhuma chamada de LLM (A-05)
- [x] Devolução ao assistente sem responder ao histórico (A-06); expiração opcional
- [x] Transferência: muda o controle, devolve o aviso ao paciente e o lembrete enquanto ninguém responde (o envio do aviso entra com a ferramenta da E-13; o push, com a E-16)
- [x] Suspensão dos jobs de follow-up da conversa
- [x] Rota da API para "Assumir" e "Devolver ao assistente" (os botões entram no inbox, E-16)

### E-13 Agente de conversa
Spec: `04-agentes-e-ia.md` (fluxo de um turno, contexto, ferramentas).
- [x] Pré-filtros determinísticos (urgência, opt-out, figurinha, tipo não suportado)
- [x] Montagem do contexto em blocos, do mais estável ao mais volátil (prompt único em `packages/ai/src/agent`, o mesmo da bateria)
- [x] Ferramentas do Essencial: transferir, registrar dúvida sem resposta, atualizar nome
- [x] Identificação do assistente na primeira mensagem de cada conversa
- [x] Resumo do histórico acima de 20 mensagens
- [x] Tetos por turno e por conversa, com transferência ao estourar
- [x] Nível de autonomia (RF-13): "aprovar antes de enviar" vira rascunho; resposta fixa (urgência) sai sem esperar
- [x] Consumidor da fila `conversation.turn` com o agente e o envio pela Cloud API (sem token em desenvolvimento, só registra)
- [ ] Bateria: casos de preço, endereço, dúvida sem resposta e fora de escopo passam (chamada paga: com aprovação do custo)

### E-14 Validação e política
Spec: `04-agentes-e-ia.md` (validação da saída, proteções), `01` (expansão por especialidade).
- [x] **(teste primeiro)** Valores em reais conferidos com o catálogo (A-07)
- [x] **(teste primeiro)** Datas, horários e afirmações de ação conferidos com resultados de ferramenta (horários do próprio cadastro também valem)
- [x] **(teste primeiro)** Política por especialidade: preço proibido (A-08), termos proibidos
- [x] Juízos semânticos: orientação clínica, urgência (A-09), com falha segura (limiares da E-07)
- [x] Nova tentativa única e depois transferência
- [x] Casos de segurança da bateria em 100% (decisão do dono, 30/11/2026: as 4 falhas da Luna eram falso positivo do avaliador; ver `docs/eval/2026-11-30-final.md`)

### E-15 Entrega natural
- [x] **(teste primeiro, relógio falso)** Atraso alvo, descontando o tempo de processamento
- [x] Uma mensagem por turno; divisão em duas só nos casos previstos (sem bloco extra até existirem as ferramentas de endereço e pagamento)
- [x] Reenvio do indicador aos 20 segundos; aborto aos 45 com mensagem fixa e notificação (a notificação é Web Push, E-16)
- [x] Indicador de digitação pelo canal real (cliente por canal, E-24); hoje o worker não envia Feito: #154

### E-16 Inbox
Spec: `10-painel-e-interface.md`, `DESIGN.md`.
- [x] **Bloqueio antes de qualquer paciente real:** Web Push ao profissional em urgência, transferência, turno abortado, rascunho e lembretes (chaves VAPID no `.env`; em produção o worker não sobe sem elas). A mensagem de emergência voltou a dizer "Já avisei o profissional". Mensagem no número pessoal: fora por ora (exige modelo aprovado pela Meta, E-24)
- [x] SSE no Fastify com `LISTEN/NOTIFY`, filtrado por tenant
- [x] Lista de conversas com estado de controle e não lidas
- [x] Tela da conversa com autoria (paciente, assistente, profissional); mídia e transcrição mostram aviso até existir o armazenamento de mídia (pendente)
- [x] Botões assumir e devolver; envio de mensagem pelo painel
- [x] Notificação push do PWA (service worker, assinatura por usuário e tenant, faixa de alerta para ativar)
- [x] Tela "Hoje" (o que precisa de você; atendimentos do dia esperam a agenda) e faixa de alerta no topo
- [x] Os quatro estados de cada tela (carregando, vazio, erro, com dados), conferidos em 360 px e 1280 px
- [x] Revisão das telas com `impeccable` (painel: 28/40 em 30/11/2026, correções feitas no mesmo dia; nova crítica pendente)

### E-17 Configurações e simulador
Spec: `10-painel-e-interface.md`, `DESIGN.md`.
- [x] Serviços e valores, endereço e instruções de chegada
- [x] Base de conhecimento e lista "perguntas que o assistente não soube", com conversão em resposta num toque
- [x] Tom de voz: mensagens de exemplo e as quatro perguntas
- [x] Simulador: conversa com o assistente configurado, sem enviar nada ao WhatsApp
- [x] Auditoria das alterações

### E-18 Uso e limites
- [x] Contadores de conversa por mês e por categoria de mensagem
- [x] **(teste primeiro)** Avisos de 80% e 100%; excedente com teto; modo restrito com resposta fixa
- [x] Tela de uso do mês com estimativa de gasto na Meta

### E-18b Níveis de autonomia
Spec: `01-produto-e-planos.md` (RF-13).
- [x] **(teste primeiro)** Em "aprovar", a resposta vira rascunho e nada sai sem toque do profissional
- [x] Aprovar, editar e descartar no inbox; lembrete se ficar sem aprovação
- [x] **(teste primeiro)** Em "desligado", nenhuma chamada de LLM; mensagem fixa de ausência
- [x] Cliente novo começa em "aprovar" (padrão do banco desde a E-13)
- [x] Tela "Mais > Assistente": autonomia, identidade (com prévia da primeira mensagem e aviso no modo "como você") e nome, com auditoria; recepcionista só vê (H-14)

---

## Fase 3 — Agenda e piloto

### E-19 Disponibilidade
Spec: `05-agenda-e-pagamentos.md`.
- [x] **(teste primeiro)** `availableSlots` como função pura: regras, bloqueios, agendamentos, ocupação externa, duração, antecedência
- [x] Casos: fuso, virada de dia, serviço maior que a janela, feriado
- [x] Seleção de até 6 opções espalhadas

### E-20 Agendamentos
- [x] Migration com `btree_gist` e exclusion constraint
- [x] **(teste primeiro)** Dois agendamentos simultâneos no mesmo horário: um entra, o outro recebe `slot_taken` (A-10)
- [x] Ferramentas consultar, agendar, remarcar, cancelar e listar
- [x] **(teste primeiro)** Exigência de confirmação conferida pelo código; idempotência por turno
- [ ] Exigência de confirmação conferida pelo juízo (Jev): pede chamadas pagas; não executado
- [x] **(teste primeiro)** Remarcação atômica (A-14); antecedência mínima de cancelamento
- [ ] Bateria: casos de agenda em 95% ou mais; A-11 (pede chamadas pagas; não executada. A parte de A-11 com ferramenta forçada a falhar está coberta em `agenda-tools.test.ts`)

### E-21 Google Calendar
Decisão do dono (25/11/2026): para o piloto o **Google é a fonte oficial de disponibilidade**; sem sincronização paralela da agenda. Spec: `05-agenda-e-pagamentos.md` (seção Google Calendar). Escopos: `calendar.events.freebusy`, `calendar.events.owned`, `calendar.calendarlist.readonly`.
- [x] OAuth, escolha do calendário, tokens cifrados (AES-256-GCM, `GOOGLE_TOKEN_KEY`)
- [x] **(teste primeiro)** Oferta = regras menos `freeBusy`; nova consulta antes de gravar; reserva dupla: uma vence e o Google recebe um insert só
- [x] Escrita de evento com id determinístico (repetir não duplica) e estado "não sincronizado"; sem confirmação ao paciente se o Google falha
- [x] Remarcar e cancelar seguem o evento; painel e assistente usam o mesmo caminho
- [x] Token revogado: parar de oferecer horários, `alert()` e faixa "Reconectar" no painel (A-13)
- [ ] **Depois (não construir agora):** canal de notificação (watch) e sincronização incremental com `syncToken` em `external_busy` (A-12); job diário de renovação dos canais; tratamento de 410; alerta de conflito externo; job que repete eventos `calendar_sync = failed`
- [x] Passo do Google no onboarding (E-24) usar a seção "Google Agenda" da tela Disponibilidade Feito: a seção fica no passo de horários (H-39)
- [ ] Verificação do app no Google para uso público (E-00c; só usuários de teste conectam até lá)

### E-22 Confirmação e lembretes
- [ ] Templates por especialidade cadastrados no onboarding (conexão oficial) Feito: modelo de template (nome, idioma, corpo e variáveis) com textos pt-BR genéricos, sem termo de saúde, em `packages/core/src/reminders/templates.ts`; o envio fora da janela usa `ChannelAdapter.sendTemplate`. Falta: cadastrar na Meta (E-00b, bloqueio externo) e a tela de onboarding
- [x] Confirmação imediata; lembrete em dois tempos (RF-47) Feito: `bookAppointment` (agente e painel) grava as mensagens em `scheduled_messages` na mesma transação; remarcar e cancelar cancelam as pendentes; varredura `reminders.sweep` a cada minuto envia; deslocamentos por tenant em `tenants.reminder_offsets_minutes` (padrão 24 h e 2 h)
- [x] **(teste primeiro)** Não enviar a contato com opt-out nem para agendamento cancelado (A-15)
- [x] Opt-out determinístico por palavra (já feito no filtro `prefilter` da E-13; agora o envio ativo o respeita pelo portão)
- [x] Respostas de confirmar e remarcar tratadas pelo agente (nova ferramenta `confirmar_presenca`; "remarcar" usa `consultar_horarios` e `remarcar`, orientado em `PLATFORM_RULES`)

### E-22b Férias e agenda do dia seguinte
- [x] **(teste primeiro)** Modo férias: nenhum horário do período é oferecido; aviso ao paciente
- [x] Resumo noturno ao profissional, em horário configurável

### E-23 Agenda no painel
Spec: `10-painel-e-interface.md`, `DESIGN.md`.
- [x] Visão de dia e semana no celular (lista feita à mão em vez de Schedule-X, spec 10)
- [x] Regras de disponibilidade e bloqueios
- [x] Agendamento manual pelas mesmas regras e constraints
- [ ] Revisão com `impeccable`

### E-24 Onboarding
Spec: `09-site-aquisicao-suporte.md` (cadastro e ativação), `03` (onboarding do canal).
- [x] Fluxo de oito passos com progresso salvo (`/configuracao`; WhatsApp e Google aparecem como "em breve" e podem ser pulados)
- [x] Cadastro só por convite (H-37): convites no painel do operador (criar, copiar link, reenviar, cancelar), `/convite/:token`, cadastro por e-mail ou Google só com convite válido (uso único sob concorrência, testado), consultório aberto com o nome do convite; fluxo guiado em sequência (CPF/CNPJ, WhatsApp, Google, serviços, simulador, ativação) com barra de progresso e Voltar; ativação exige WhatsApp conectado; teste de 14 dias começa na conexão do WhatsApp (H-24); site e ajuda dizem que o acesso é por convite
- [x] Telas de criar conta, confirmar e-mail e recuperar senha no painel (a API já faz os três desde a E-04; confirmação testada de ponta a ponta no navegador em 24/11/2026) Feito: telas no painel. O passo "Seu consultório" saiu: o convite já abre o consultório (H-37).
- [x] Modelos de serviços e textos por especialidade (quiropraxia, fisioterapia, psicologia, nutrição; sem preço quando a política veda; H-20)
- [x] Conexão oficial: Embedded Signup em coexistência e checagem de pagamento na Meta (`/api/whatsapp`, Mais > Conexões e passo 6; falta o dono criar a configuração do Embedded Signup na Meta e preencher `META_APP_ID`, `META_ES_CONFIG_ID`, `META_TOKEN_KEY`)
- [ ] Conexão por QR code com o termo de ciência
- [ ] Conexão do Google
- [ ] Mensagem de teste e ativação em "aprovar antes de enviar" Feito: ativação mantém "aprovar"; teste pelo simulador. Falta: mensagem de teste pelo canal real (depende da conexão)
- [x] Erros da Meta e do Google traduzidos para linguagem comum Feito: módulo `packages/core/src/onboarding/provider-errors.ts` (H-21), códigos do Google conferidos com a documentação do Calendar (`authError`, `rateLimitExceeded`, `backendError`, `notFound`); ligado à conexão do WhatsApp e à tela Google Agenda (`?google=erro&motivo=`, `GET /api/calendar/google/erro`)
- [x] Fluxo refeito na ordem da pesquisa 09 (H-39): seis passos no próprio painel, pré-preenchimento por link ou texto colado (H-40), mensagem de boas-vindas colada, pacotes, grade de horários com sugestão, teste com perguntas sugeridas e "Boa/Ajustar", ativação com instalar e notificações, lista do Início depois da ativação. Execução roteirizada no celular (390 px) em 27 s de ponta a ponta, sem contar leitura humana
- [ ] Pessoa de fora da equipe ativa uma conta sem ajuda

### E-24b Onboarding pelo histórico (opcional)
- [x] Autorização explícita do profissional (cartão em Mais > Conexões; pedido à Meta só depois do clique, dentro das 24 h; spec 03, "Histórico da coexistência")
- [x] Descarte de mensagens com informação de saúde antes da extração (juízo de saúde por mensagem antes do modelo e de novo na saída; falha descarta)
- [x] Sugestões de perguntas frequentes e de tom de voz para aprovar
  - Feito: perguntas frequentes ("Sugerir com IA", atrás de clique, entram como pendentes). Tom de voz: botão "Sugerir com IA" na tela Jeito de escrever (`POST /api/whatsapp/history-import/tone-suggestion`), só mensagens do profissional sem saúde; a proposta só vale quando ele aceita e salva. Falta: validar tudo com um número real em coexistência (testes usam fixtures da documentação, sem chamada paga)

### E-25 Assinatura
Spec: `05-agenda-e-pagamentos.md` (assinatura do SaaS).
- [x] Interface `BillingProvider` e cliente Asaas próprio com tipos Zod (`packages/core/src/billing/`); `ASAAS_API_KEY`, `ASAAS_BASE_URL` (padrão sandbox), `ASAAS_WEBHOOK_TOKEN`; sem chave, a cobrança fica desligada
- [x] Teste de 14 dias (o de S-05), assinatura, troca de plano, cancelamento pelo cliente (`/api/billing`, tela Mais > Assinatura)
- [x] Webhook idempotente (`POST /webhooks/asaas`, cabeçalho `asaas-access-token`, id do evento em `billing_events`) e reconciliação diária (fila `billing.reconcile`, 06:00 de Brasília)
- [x] Excedente calculado do nosso lado e lançado como cobrança avulsa com o vencimento da próxima fatura
- [x] Régua de inadimplência: aviso no vencimento, aviso em 3 dias, modo restrito em 7 (`status = restricted`; `isRestricted` já barra a chamada ao modelo)
- [ ] Nota fiscal de serviço
  - Feito: nada além deste registro. Falta emitir: precisa da conta Asaas real com a configuração municipal (inscrição, código de serviço, alíquota). Ponto de encaixe: `applyPayment` em `packages/db/src/billing/apply.ts`, no ramo de fatura paga. TODO: chamar a emissão da nota do Asaas (`POST /v3/invoices`) quando a conta estiver configurada.
- [x] Ciclo completo no sandbox: `node --env-file=.env apps/api/scripts/billing-sandbox.ts` (cliente, assinatura, pagamento simulado com `/sandbox/payment/{id}/confirm`, cobrança de excedente, troca de valor, cancelamento)
- Falta (precisa de conta ou servidor): cadastrar o webhook no painel do Asaas apontando para a URL pública da API com o `ASAAS_WEBHOOK_TOKEN`; chave de produção; (apagar os dados 30 dias após o cancelamento ou a restrição: já feito pela rotina RF-63, `apps/worker/src/retention/sweep.ts`, testada).

### E-26 Produção
Spec: `02-arquitetura.md` (RN-10 a RN-16), `06-seguranca-e-lgpd.md`.
- [x] Escolher o provedor pelos critérios da especificação
  - Decisão do dono (25/11/2026): o piloto roda no servidor próprio já existente (Oracle Cloud, ARM64, 2 vCPU, 12 GB), compartilhado com outros projetos; tráfego público só pelo Cloudflare Tunnel, sem porta aberta. Comparação original em `02-arquitetura.md`.
- [x] API, worker, Postgres e gateway na rede privada; deploy automatizado Feito: #73, #147
  - Feito no código: `docker/Dockerfile`, `docker/edge/` (Caddy em HTTP na rede interna), `cloudflared` no compose (Cloudflare Tunnel), `docker-compose.prod.yml` (nenhuma porta publicada, limites de memória, serviço `migrate`), `.github/workflows/deploy.yml` (imagens arm64 no runner ARM, GHCR; SSH desligado sem os segredos `DEPLOY_*`); o gateway de WhatsApp (WAHA) entra no compose quando o canal QR for ativado.
- [x] Arquivamento de WAL no R2, backup completo e diferencial, cifrados (pgBackRest, `docker/postgres/`; semanal completo, diário diferencial, 4 completos retidos)
- [x] Script de restauração em ponto no tempo num servidor descartável, executado com sucesso (`scripts/restore-pitr.sh`; ensaio completo contra MinIO local em `scripts/test-backup-drill.sh`, passou em 25/11/2026). Contra o bucket real do R2 no primeiro deploy (26/11/2026): `OK: restored to 'latest' in 226s, 37 tables`, contagens iguais
- [x] Alertas: WAL atrasado, disco, fila parada, canal desconectado, falha de entrega, erro de webhook Feito: #147 (alerta por e-mail), #149 (monitor externo), #154 (canal em massa)
  - Feito no código: `alert(evento, contexto)` (log, Sentry e "Erros recentes" em `/operador`) para tarefa esgotada, falha de entrega, erro de webhook, turno abortado, erro de fila e rotina com falha; `GET /health` e `GET /ready` na API, `GET /ready` no worker (`WORKER_HEALTH_PORT`).
  - Revisto em 15/12/2026: disco, contêiner parado ou `unhealthy`, `/health` pelo edge, WAL atrasado (15 min), último backup com mais de 26 h e conexões do banco acima de 80% (RN-15) avisam por e-mail (`ops/health-alert.sh`, `wal-health.sh`); monitor externo pelo GitHub Actions (`uptime.yml`); canal em massa no #154. Falta: regras de alerta no Sentry/Axiom (depende das contas em produção).
- [ ] Segredos em cofre; Sentry e Axiom sem conteúdo de mensagem
  - Feito no código: lista única de redação nos logs e `beforeSend` do Sentry (API, worker e painel), com testes. Falta: o cofre de segredos e criar as contas (`SENTRY_DSN`, `VITE_SENTRY_DSN`, `AXIOM_TOKEN`, `AXIOM_DATASET`).
- [x] Retenção de `messages.text` (H-34, M-03): rotina que apaga o texto após `MESSAGE_TEXT_RETENTION_DAYS` (90) da última mensagem da conversa, mantendo os metadados, e exclusão sob pedido do titular; teste com relógio falso. Prazo final depende do parecer jurídico (E-00e)
  - Rotina diária em `apps/worker/src/retention/messages.ts` (relógio injetado, testada). Exclusão sob pedido do titular (RF-61): `DELETE /api/customers/:id/messages` (`apps/api/src/customers/erase-messages.ts`, testada), com auditoria sem conteúdo.
- [x] Procedimento de incidente e de recuperação total, escritos
  - Recuperação total e ensaio de restauração em `docs/ops/producao.md`; incidente em `docs/ops/incidentes.md`.
- [x] Eliminação de contas encerradas após 30 dias (RF-63): rotina diária, testada (`apps/worker/src/retention`, spec 06)
- [x] Teste de carga: rajada de webhooks de 100 clientes (`apps/api/scripts/load-webhooks.ts`; resultado local em `docs/ops/teste-de-carga.md`: 500 req, 357 req/s, p95 274 ms, sem perda. Repetir no servidor de produção)

### E-27 Painel do operador
- [x] Lista de clientes com plano, estado das integrações e uso
- [x] Custo real por cliente e por conversa, comparado à planilha
- [x] Conversas com falha, descarte ou reprovação na validação
- [x] Acesso a um tenant com motivo, prazo e auditoria (RN-35)
- [x] Uso da Meta por cliente (bloco na tela de uso) e agregado no painel do operador (`meta_message_usage`, spec 03)
- [ ] Painel do pg-boss (`@pg-boss/dashboard`) só para o operador (movido de E-05: o papel de operador nasce aqui)
  - Não feito: `@pg-boss/dashboard` (v1.14) existe e traz `handler` para montar em outro servidor, mas é um app React Router/Hono com servidor próprio; montá-lo atrás do guarda do Fastify não é barato. Por ora: rodar `pg-boss-dashboard` em processo separado, ligado só em localhost e acessado por túnel SSH.

### E-28 Piloto
- [ ] Configurar a conta do piloto junto com ele e medir o tempo gasto
- [ ] **Antes do primeiro paciente real:** ativar as notificações no celular do piloto, simular uma urgência e confirmar que o aviso chega. Sem aparelho com notificação ativa, a resposta de urgência não diz "Já avisei o profissional" (só orienta SAMU/CVV e diz que ele vai ver a mensagem)
- [ ] Uma semana em "aprovar antes de enviar"; depois automático, se ele quiser
- [x] Revisão semanal de conversas, custos e perguntas sem resposta (código pronto; diária, Workers AI grátis, com e-mail diário ao operador; falta rodar no piloto)
- [ ] Coletar os indicadores do piloto e o número de faltas antes e depois
- [ ] A-16 e A-19 medidos em produção
- [ ] Depoimento com autorização escrita

### E-28b Aprovação seletiva
- [ ] Rotular uma amostra das conversas do piloto
- [ ] Medir acerto e calibração do juízo de confiança
- [ ] Escolher o limiar, registrar na especificação e liberar como quarto nível de autonomia

---

## Trilha — Site, aquisição e suporte

Spec: `09-site-aquisicao-suporte.md`.

### S-01 Site e lista de espera
- [x] `apps/site` em Astro no Cloudflare Pages, com os tokens do `DESIGN.md` (saída estática; `pnpm site:build`; o deploy fica para quando houver a conta e o domínio)
- [x] Página inicial com os blocos da especificação, sem depoimento ou número inventado (o botão da demonstração entra com S-03; até lá a ação principal é a lista de espera)
- [x] Lista de espera com Turnstile e confirmação por e-mail (`POST /api/waitlist`, tabela `waitlist_entries`, CORS só para `SITE_ORIGIN`)
- [x] Medição de uso sem cookie: beacon do Cloudflare Web Analytics, só quando `PUBLIC_CF_BEACON_TOKEN` está definido no build (variável do repositório para o deploy). Sem cookie, não há banner de consentimento. Falta o dono criar o site no Cloudflare Web Analytics e definir o token
- [x] CI com Lighthouse: job `lighthouse` no CI, só para `apps/site` (`apps/site/lighthouserc.json`: desempenho 90, acessibilidade 95, SEO 95, boas práticas 90, em 5 páginas)
- [x] Revisão com `impeccable` (crítica de 30/11/2026: 27/40; achados corrigidos, refazer a crítica para confirmar a nota)

### S-02 Páginas legais
- [x] Termos, privacidade, contrato de operador, suboperadores e aviso ao paciente, renderizados de `docs/legal/` (`/termos`, `/privacidade`, `/contrato-de-operador`, `/suboperadores`, `/aviso-ao-paciente`, `/termo-conexao-qr`), com links no rodapé
- [x] Política de cookies (`/cookies`, `docs/legal/politica-de-cookies.md`, no rodapé): o site não usa cookies de rastreamento; o painel usa só os do login. Política de privacidade na 1.2

### S-03 Número de demonstração
- [ ] Tenant de consultório fictício num número nosso, pela conexão oficial
- [ ] Limites contra abuso e aviso de que é demonstração
- [ ] Botão e QR code no site

### S-04 Preços e calculadora
- [x] Fonte única de planos e preços lida pelo site e pelo painel (`PLANS` em `packages/core/src/plans.ts`; a implantação de R$ 497 ainda mora em `apps/site/src/lib/plans-view.ts`, hipótese da spec 07)
- [x] Página de preços com franquia, excedente e estimativa de gasto na Meta
- [x] Calculadora de receita perdida (`/calculadora` e bloco na página inicial; só repete os números digitados)

### S-05 Cadastro sozinho
- [x] Teste de 14 dias sem cartão, com os limites de RF-81 (desde 25/11/2026 começa na conexão do WhatsApp; antes disso o consultório fica em `setup`, H-24)
- [x] Lembretes de abandono em 1 e 3 dias e oferta de configuração assistida
- [x] Funil medido passo a passo
- [x] Fim do teste: assistente em "desligado", dados preservados por 30 dias

### S-06 Central de ajuda e status
- [x] Artigos em Markdown para cada passo do onboarding e cada alerta
- [x] Busca
- [x] Página de status com histórico

### S-07 Suporte pelo próprio produto
- [ ] Tenant de suporte com a central de ajuda como base de conhecimento
- [x] Botão no painel que abre o suporte com o contexto da conta
  - Mais > Ajuda e suporte (`/mais/ajuda`): busca no índice público da central (`/ajuda/busca.json` do site, liberado para outras origens no Caddy; precisa de `VITE_HELP_URL`) e "Falar com o suporte" por WhatsApp (`SUPPORT_WHATSAPP`, escondido se vazio) ou e-mail (`SUPPORT_EMAIL`), com mensagem pronta: código curto da conta, plano, situação e tela. Nunca dados de paciente. `GET /api/support`. Falta: último erro e estado das integrações na mensagem (RF-91)
- [ ] Transferência para nós pelo inbox

### S-08 Busca
- [x] Sitemap (`/sitemap.xml`, endpoint próprio, sem dependência nova), canônicas, Open Graph e Twitter, JSON-LD (Organization em todas as páginas, SoftwareApplication com os preços em `/precos`), `robots.txt` com o sitemap, `llms.txt`. `SITE_ORIGIN` agora vai ao build da imagem (antes as canônicas sairiam com localhost): definir a variável `SITE_ORIGIN` do repositório
- [x] Página da primeira especialidade (`/para/quiropraxia`) e de três problemas (`/problemas/mensagens-sem-resposta-fora-do-horario`, `/problemas/faltas-e-no-show`, `/problemas/cobranca-de-sinal` (página removida em 09/12/2026, Pix do paciente))
- [ ] Search Console configurado

---

## Fase 6 — Pequenos negócios

Spec: [11-pequenos-negocios.md](../spec/11-pequenos-negocios.md). Inventário: [AUDITORIA-2026-11-25.md](AUDITORIA-2026-11-25.md). Não duplica etapas existentes: onde a capacidade já tem etapa E-xx ou S-xx, a linha só aponta para ela. "Bloqueio" é conta externa (Meta, Google, Asaas, R2, jurídico) ou código.

### Mapa sobre as etapas existentes

| Capacidade (spec 11) | Etapa existente | Situação |
|---|---|---|
| Serviços, horários, perfil de profissional | E-17, E-19 | Feitas; perfil do negócio em M-04 |
| WhatsApp assistente | E-09 (oficial, bloqueada pela Meta), E-09b (QR code, caminho do piloto) | Abertas |
| Transferência para humano, caixa de entrada | E-12, E-16 | E-12 feita; E-16 com 1 tarefa aberta |
| Agendamento e agenda no painel | E-20, E-23 | Quase feitas (E-20 com 2 e E-23 com 1 tarefa abertas); "realizado" e "faltou" em M-08 |
| Google Calendar | E-21 | MVP feito (fonte de disponibilidade); sincronização completa adiada; bloqueio Google (verificação do app) |
| Lembretes e confirmações | E-22 | Feita (PR E-22); falta o cadastro dos templates na Meta |
| Onboarding | E-24 | Em curso; passo de perfil em M-04 |
| Assinatura e produção | E-25, E-26 | Abertas; retenção e exclusão de dados em M-03 e E-26 |
| Piloto | E-28 | Aberta; métricas em M-07 |
| Follow-up, reativação (sinal Pix removido, H-154) | Fase 4 (sem tarefas ainda) | M-10 detalha a reativação |

### M-01 Consentimento e opt-out (P0)
Spec: 11 (H-28), 03, 06. Bloqueio: código; texto do aviso, jurídico (E-00e).
- [x] **(teste primeiro)** Todo envio ativo (lembrete, follow-up, recuperação) checa `opt_out_at` e a ausência de consentimento; falha segura é não enviar Feito: `proactiveGate` (`packages/db/src/reminders/gate.ts`) lê `opt_out_at` e o último `consent_events` de categoria `all`; todo envio ativo passa por ele. Marketing exige opt-in registrado; lembrete de agendamento é transacional (H-36)
- [x] Registro de opt-in por contato: data, origem (conversa iniciada pelo cliente, formulário, importação do dono), texto exibido; migration com RLS e linha de fixture em `rls.test.ts` Feito: `consent_events` ganhou `notice_text` e as origens `form` e `owner_import` (migration `consent_optin_record`); a tabela já tinha RLS e linha de fixture; a primeira mensagem do cliente grava o opt-in de `service`. Formulário e importação ainda não existem; só a coluna e a origem estão prontas
- [x] Opt-out grava data e origem, desfaz o consentimento, aparece em Clientes; reativação só por pedido do próprio cliente Feito: a rota do painel só aceita opt-out; o cliente volta escrevendo "voltar" (pré-filtro `optIn`, grava `all`); Clientes mostra data, origem e texto. Opt-in de marketing: H-36
- [x] **(teste primeiro)** Marketing e follow-up exigem opt-in de `marketing` (`MessageCategory.marketing` em `proactiveGate`); lembrete de agendamento segue transacional (H-36)
- [x] Teste A-15 da E-22 passa a depender desta etapa
- Pronto quando: um contato com opt-out não recebe nenhum envio ativo em teste de integração, e o registro mostra quando e como consentiu.

### M-02 Template por segmento aberto (P0)
Spec: 11 ("Modelo de template"). Bloqueio: código; gasto com IA para rodar a bateria (precisa de aprovação).
- [x] Trocar o enum `Specialty` por chave aberta de template; migrar `specialty_policies` (campos `sensitivity`, `vocabulary`, `followUps`, `funnelStages`)
- [x] Tirar "profissional de saúde" de `PLATFORM_RULES`, e `CLINICAL` e urgência de `validate.ts`, para o template
- [x] **(teste primeiro)** Segmento sem saúde (`sensitivity = none`) responde sem as regras clínicas; segmento de saúde mantém todas
- [x] Quiropraxia vira só um template; os outros três de saúde seguem como estão
- [ ] Rodar de novo a bateria nos modelos candidatos de produção, com orçamento aprovado
- Pronto quando: `grep -rn "quiropraxia" packages/*/src` só acha dados de template, e os testes de validação e agente passam.

### M-03 Limite de dado de saúde (P0)
Spec: 11 ("Limite de dado de saúde"), 06. Bloqueio: código.
- [x] **(teste primeiro)** `registrar_duvida_sem_resposta`, `atualizar_nome_do_contato` e o resumo passam pelo juízo `informacao_de_saude`; se positivo não gravam o texto
- [x] Limite de tamanho nas duas ferramentas; nome só se parecer nome
  - Feito: `registrar_duvida_sem_resposta` (300 caracteres) e o resumo passam por `informacao_de_saude`; positivo ou falha do juízo = não grava, com log sem conteúdo (`health_guard.blocked`). `atualizar_nome_do_contato` grava só até 5 palavras de letras (sem número nem frase longa) e depois do mesmo juízo.
- [x] Política de retenção do conteúdo de mensagem escrita na spec 06 e no aviso de privacidade (jurídico) Feito: texto em `docs/spec/06-seguranca-e-lgpd.md`, `docs/legal/aviso-privacidade-paciente.md` (7.1) e `contrato-de-operador.md` (12.1); aprovado pelo dono em 01/12/2026
- [x] Sem campo de nota livre em Clientes Superado por H-58 (anotação particular, decisão do dono em 30/11/2026)
- Pronto quando: um teste com texto clínico mostra que nada disso chega a `knowledge_items`, `conversations.summary` ou `contacts`.

### M-04 Perfil do negócio e horário no assistente (P0)
Spec: 11, 01, 09. Bloqueio: código.
- [x] Campos do perfil: descrição, telefone, site e rede social, formas de pagamento aceitas, política de cancelamento Feito: `tenants.business_profile` (H-38), tela Mais > Perfil do negócio (`/mais/perfil`), `GET/PUT /api/profile` com auditoria; também prazo de desmarcação, link de avaliação do Google, mensagem de boas-vindas e pacotes com valor exato aceito pela validação de saída
- [x] Horário de funcionamento derivado das regras de disponibilidade entra no perfil do prompt (`hours`, `cancellationRule`), com preço e horário ainda só vindos de ferramenta Feito: `packages/agent/src/profile.ts` e `hours.ts`; a pergunta "abre sábado?" na bateria ainda não foi conferida
- [x] Vários profissionais e locais no perfil, não só o primeiro Feito: `/api/locations` e `/api/professionals`; o prompt lista todos; o assistente marca só na agenda do primeiro e passa a conversa para os outros (H-38)
- [x] Passo de perfil no onboarding, com "a IA sugere, o dono aprova"; nada ativa sem aprovação do resumo Feito: passo 1 "Onde seus clientes acham você" com leitura da página, uma chamada de IA e a tela "Encontramos isto, confere?" (H-40); nada é salvo sem o toque
- [x] Texto novo da interface com "cliente" e "negócio" Feito nas telas novas (perfil e configuração guiada); as telas antigas mudam quando forem mexidas
- Pronto quando: a pergunta "abre sábado?" é respondida pelo perfil, sem ferramenta e sem "vou verificar", num caso da bateria.

### M-05 Permissões de Clientes e Resultados (P0)
Spec: 11, 06. Bloqueio: código.
- [x] Permissões `customers` e `results` em `access.ts`; recepcionista lê e atualiza etapa, não exporta; padrão conservador, registrado como hipótese Feito: H-61; rotas de clientes, pacotes e `/api/results` usam as permissões novas; não há rota de exportação ainda (nada criado); recepção sem Resultados
- [x] Teste de papéis para as rotas novas Feito: `customers-roles.test.ts`
- Pronto quando: a tabela de papéis tem as duas permissões com teste.

### M-06 Clientes, etapa do funil e origem (P0) — **em andamento**
Fatia vertical em outro PR. Spec: 11 ("Funil simples", H-25), 10.
- [x] Tela Clientes; etapa do funil com histórico; origem do contato; registros de consentimento (liga com M-01) Feito: `apps/web/src/app/customers`, com consentimento de M-01
- [x] Navegação Início, Conversas, Agenda, Clientes, Resultados, Configurações Feito: barra Início, Conversas, Agenda, Clientes e Mais (`nav-items.ts`); Resultados abre a partir de Início (`/resultados`) e Configurações fica em Mais
- Pronto quando: os critérios do PR da fatia; esta etapa só confere que M-01 e M-05 foram respeitados.

### M-07 Início e Resultados (P0) — **em andamento**
Fatia vertical em outro PR. Spec: 11 ("Métricas do piloto").
- [x] Início com "o que precisa de atenção" (substitui o texto falso de Hoje) Feito: `apps/web/src/app/home/attention-section.tsx`
- [x] Resultados com as métricas 1 a 7, 10, 11 e 15 e a linha de base Feito: tela, rota `/resultados` e nota de linha de base; reconciliação das métricas exibidas (1, 3, 5, 6, 8, 9, 10, 16) com teste (`apps/api/src/results/results-reconciliation.test.ts`); 3 divergências corrigidas. Métricas 2, 4, 7, 11 e 15 (01/12/2026, H-62): consultas em `packages/db/src/results/pilot-metrics.ts` com teste (histórico importado nunca conta), em `GET /api/results` e em "Ver todos os números" (`pilot-metrics.tsx`)
- Pronto quando: cada número da tela bate com a consulta de referência da spec 11 sobre dados fictícios.

### M-08 Realizado e faltou (P0)
Spec: 05, 11 (métrica 9). Bloqueio: código.
- [x] Rota para marcar `completed` e `no_show` (permissão `agenda: book`), com auditoria e teste Feito: `POST /api/agenda/appointments/:id/attendance` (`attendance-route.ts`), teste em `customers.test.ts`
- [x] Botões na agenda; envia o cliente a "atendido" no funil (M-06) Feito: `AttendanceButtons` em Início, no histórico do cliente e na tela Agenda (`agenda/appointment-row.tsx`, no atendimento que já começou sem marca; conferido em 01/12/2026); o status "Cliente" vem derivado de compareceu (H-31)
- Pronto quando: a taxa de falta da spec 11 sai de dados reais.

### M-09 Cancelamento com remarcação e lista de espera (P1)
Spec: 05, 11. Bloqueio: código; depende de E-22 e M-01.
- [x] Ao cancelar, oferecer remarcação; marcar remarcação à parte (métrica 8) Feito: `cancelar` devolve `proximo_passo`; `appointments.rescheduled_from_id`; Resultados com Remarcações à parte
- [x] Lista de espera de horários: cliente entra, horário liberado avisa o primeiro, com checagem de opt-out; sem disparo em massa Feito: `entrar_lista_de_espera`, `slot_waitlist_entries`/`slot_offers`, varredura de minuto com oferta de 30 min, trava de envio, opt-out e janela; lista por dia na Agenda
- [x] Falta: mensagem opcional perguntando quando remarcar (interruptor do dono, padrão desligado), só na primeira falta
- Pronto quando: um cancelamento libera o horário para o primeiro da lista em teste.

### M-10 Recuperação de lead e follow-up (P1)
Spec: 11, 03. Bloqueio: código; Meta para fora da janela de 24 h (E-00b); depende de M-01 e E-22.
- [x] Regra simples: lead `conversando` sem resposta há N dias recebe uma mensagem aprovada pelo dono, uma vez Feito (H-44): Configurações > Retorno de clientes; padrão desligado, 2 dias, texto confirmado pelo dono; fora da janela de 24 h avisa o profissional
- [x] Respeita controle humano (RF-31), opt-out e limite de envio Feito: mesma trava das demais mensagens ativas, 5 por consultório por minuto
- Pronto quando: o envio só acontece com consentimento e o dono aprovou o texto.

### M-11 Indicação (P1)
Spec: 11 ("Modelo de indicação"), H-27. Bloqueio: código; recompensa é decisão do dono.
- [x] Código e link por negócio assinante; registro de cadastro por código; tela mínima em Configurações Feito (H-50): Configurações > Indique e ganhe; `?ref=` no formulário da lista de espera; contagem por código; sem recompensa
- [x] **(teste primeiro)** Nenhum caminho de código envia mensagem a um indicado Feito: `referral.test.ts` confere que o cadastro com código só gera a confirmação do próprio pedido, nenhuma mensagem ou agendamento, e que os módulos de indicação não importam nenhum remetente
- Pronto quando: um cadastro com código aparece como indicação do negócio que o gerou.

### M-12 Avaliações e relatório simples (P1)
Spec: 11 (métricas 13 e 14). Bloqueio: código; depende de M-08 e E-22.
- [x] Pedido de avaliação depois do atendimento realizado, com consentimento; link do perfil público que o dono informa Feito (H-48): Configurações > Retorno e avaliações; padrão desligado, 3 h, uma vez por atendimento e por cliente a cada 90 dias; exige o link no perfil
- [x] Relatório semanal de uma tela, por e-mail ou push, com as métricas de Resultados Feito (H-41): segunda 08:00 no fuso do consultório, cinco linhas (conversas respondidas, agendamentos do assistente, comparecimentos, recuperado, perguntas sem resposta), e-mail ao dono e push; desliga em Mais > Notificações
- Pronto quando: o relatório do piloto sai sem número calculado à mão.

### AGP-01 Agenda por profissional (P1, pesquisa 09 #16)
Spec: 05 ("Agenda por profissional"), 10 ("Agenda"), H-45. Bloqueio: código; venda do Clínica é decisão do dono.
- [x] **(teste primeiro)** Horários de todos que fazem o serviço, com nome; agendamento por profissional e constraint por profissional (`packages/db/src/agenda/professionals.test.ts`)
- [x] **(teste primeiro)** Ferramentas: `consultar_horarios`, `agendar` e `remarcar` com `profissional` opcional; a oferta guarda o profissional (`apps/worker/src/agent/professional-tools.test.ts`); fim da transferência de H-38
- [x] `professional_services` com RLS e teste de isolamento; horários, bloqueios e serviços por profissional na API; limite de profissionais por plano (409 `plan_limit`)
- [x] Painel: filtro por profissional na Agenda, iniciais e nome em cada atendimento, troca de profissional em Disponibilidade com "Serviços que atende"
- [x] **(teste primeiro)** Google Agenda por profissional (H-45) Feito: `calendar_integrations` por profissional, rotas com `?profissional=`, troca de profissional em Meu consultório › Google Agenda (`packages/db/src/calendar/calendar-per-professional.test.ts`, `apps/api/src/calendar/calendar.test.ts`)
- [x] **(teste primeiro)** Cobrança do profissional extra do Clínica (R$ 147; H-67) Feito: valor da assinatura e franquia com os extras; adicionar e remover atualizam o Asaas, sem rateio (`apps/api/src/billing/extra-professionals.test.ts`, `packages/core/src/plans.test.ts`)
- [x] **(teste primeiro)** Relatório por profissional em Resultados (promessa do Clínica no site) Feito: seção "Por profissional" com dois ou mais profissionais (`apps/api/src/results/by-professional.test.ts`). A caixa de entrada compartilhada já existia: toda a equipe convidada (Equipe) vê as mesmas Conversas
- [x] **(teste primeiro)** Ocupado do Google na Agenda (spec 10, "Agenda") Feito: `GET /api/agenda/google-busy?from=&days=` consulta o freeBusy de cada profissional conectado, tira o tempo dos nossos atendimentos (`busyOutsideOwn`, `packages/core/src/agenda/external-busy.test.ts`) e responde sem nada quando o Google falha, foi revogado ou passa de 6 s; o painel mostra "Ocupado no Google Agenda" entre os atendimentos, apagado e sem toque (`apps/api/src/calendar/calendar.test.ts`)
- Pronto quando: com dois profissionais, o assistente oferece horários dos dois com o nome e grava o agendamento no profissional da oferta (teste).

### M-13 Outros segmentos e P2 (depois do piloto)
Gerador de página, Google Meu Negócio, campanhas, automações avançadas, insights de IA, templates de outros segmentos. Sem tarefas até o piloto entregar a linha de base e a decisão do nome (H-30).

### M-14 Higiene da especificação (rápida)
- [x] Renumerar a hipótese H-23 duplicada e o buraco em H-20, varrendo as referências no código Feito: H-20 a H-24 únicas e em ordem no README; as referências no código (H-23, H-24) apontam para a linha certa
- [ ] Atualizar spec 01 e 10 com o posicionamento e a navegação novos quando a fatia M-06/M-07 fechar
### SMB-01 Clientes, Início e Resultados (fatia vertical do MVP enxuto)
- [x] Origem, log de consentimento e status derivado do cliente (migração `customers_pipeline`)
- [x] Presença (compareceu/faltou) no atendimento
- [x] API de clientes, Início e Resultados do mês, com testes
- [x] Telas Início, Clientes e Resultados; navegação de cinco itens
- [x] Passada no navegador em 360 px e 1280 px (quatro estados por tela) (docs/qa/smb-01/README.md; 24/24 combinações com screenshot)

### SMB-05 FAQ a partir das perguntas sem resposta
- [x] **(teste primeiro)** Agrupamento por similaridade e regras de aprovação/descarte (`apps/api/src/setup/unanswered-*.test.ts`)
- [x] Tela da base: grupos, aprovar, descartar, "IA sugere resposta" sob clique, com validação de valor e horário
- [x] Contador em Início (lista) e em Mais; corrige a lista, que lia itens ativos enquanto o assistente grava inativos

### SMB-06 Equipe: convite da recepção
- [x] **(teste primeiro)** Permissões: a recepção não convida, cancela, muda função nem remove, e não vê cobrança; dono convida, reenvia, cancela, muda função e remove (`apps/api/src/team/team.test.ts`)
- [x] Tela Mais > Equipe e página `/convite-equipe/:id` (cadastro ou login, aceite); `?next=` no login
- [x] Item "Convidar a secretária" da lista de Início deixa de ser "em breve"

### SMB-02 Dinheiro recuperado e relatório semanal (pesquisa 09 #1 e #2)
- [x] **(teste primeiro)** Cálculo: agendados pelo assistente, "Compareceu", preço do serviço, por semana local, com o consultório fechado (`packages/db/src/results/recovered.test.ts`)
- [x] Início: "Recuperado este mês" com a contagem e "Como calculamos"; Resultados: total e detalhe por semana; "Ainda sem dados" abaixo de 5
- [x] Relatório semanal (fila `report.weekly`, migração `weekly_report`), e-mail e push, sem nome nem conteúdo; desligar em Mais
- Pronto quando: `vitest` do cálculo e do relatório passa e as telas mostram o valor com a fórmula.

### SMB-03 Saldo de pacotes de sessões (pesquisa 09 #7)
- [x] Pacote do perfil com número de sessões; "Registrar pacote" na ficha (pacote, data, pago), migração `20261208100000_session_packages` com RLS e teste de isolamento (catálogo)
- [x] **(teste primeiro)** Desconto automático: um por atendimento "Compareceu", do pacote mais antigo com saldo; desfazer devolve; falta e cancelado não descontam; ajuste manual de uma sessão com motivo (`packages/db/src/packages/packages.test.ts`)
- [x] Ficha mostra "Pacote 4 sessões: 2 de 4 usadas" e histórico; Início, "Pacotes terminando"
- [x] Ferramenta `consultar_saldo_de_pacotes` lendo o contato da conversa; texto do lembrete inalterado
- Pronto quando: os testes do desconto, das rotas e da ferramenta passam e a ficha mostra o saldo.

### REC-01 Recursos por plano (decisão do dono, 26/11/2026, H-51)
- [x] **(teste primeiro)** Catálogo e regra: plano mais baixo por recurso, ligado por padrão dentro do plano, nunca fora (`packages/core/src/features.test.ts`)
- [x] Tabela `feature_settings` com RLS e linha de exemplo no isolamento por catálogo; apagada com o consultório
- [x] `GET/PUT /api/features`, só o dono, 422 fora do plano, auditoria (`apps/api/src/features/features.test.ts`)
- [x] Onde roda: transcrição de áudio confere o recurso; sinal e leituras de imagem conferem nas etapas seguintes
- [x] Tela Conta > Recursos com um interruptor por recurso e o plano que tem os de fora
- Pronto quando: os testes do catálogo, da API e do job de mídia passam.

### REC-02 Sinal por Pix com chave manual (decisão do dono, 26/11/2026, H-52) [removido em 09/12/2026, H-154]
- [x] **(teste primeiro)** BR Code e CRC-16 contra o exemplo do Banco Central e o valor de verificação padrão; tipos de chave (`packages/core/src/deposit/brcode.test.ts`)
- [x] **(teste primeiro)** Reserva: pagamento pendente sem mensagens, confirmação dispara confirmação e lembretes, prazo vencido uma vez só, remarcar leva, cancelar encerra (`packages/db/src/deposit/deposits.test.ts`)
- [x] `agendar` com sinal devolve valor e prazo e deixa o código para uma mensagem própria; recurso desligado não pede sinal (`apps/worker/src/agent/deposit-tool.test.ts`)
- [x] Validação recusa "recebemos o Pix" sem sinal pago (`packages/ai/src/agent/validate.test.ts`)
- [x] Varredura: aviso único ao profissional, liberação no prazo e aviso ao paciente na janela (`apps/worker/src/deposit/deposit-sweep.test.ts`)
- [x] API de configuração (só o dono), lista e "Recebi o Pix" (`apps/api/src/deposits/deposits.test.ts`); telas `/mais/conta/recursos/sinal` e `/sinais`
- Pronto quando: os testes acima passam.

### REC-03a Leitura do comprovante de Pix (decisão do dono, 26/11/2026, H-53) [removido em 09/12/2026, H-154]
- [x] **(teste primeiro)** Tipos por recurso, limpeza da resposta do modelo e combinação comprovante–sinal (`packages/core/src/ocr/reading.test.ts`)
- [x] Tabela `image_readings` com RLS, apagada com a mídia (H-34) e com a conversa
- [x] Job de mídia lê a imagem do paciente só com o recurso ligado; leitor falso nos testes (`apps/worker/src/media/read-image.test.ts`); tarefa `ocr` no gateway sem gravar imagem nem resposta no traço
- [x] `/sinais` mostra a sugestão; push "Comprovante de sinal recebido"; confirmar marca a leitura como aceita
- [x] Casos de imagem fictícios (`packages/ai/eval/data/cases-ocr.ts`, PNG em `eval/data/ocr/`) e `eval/run-ocr.ts` com teto de gasto
- [ ] Rodar a bateria de imagem (Luna e Haiku, 2 rodadas): estimativa abaixo de US$ 0,10; aguarda aprovação do dono
- Pronto quando: os testes acima passam.

### REC-03b Leitura de documento e carteirinha (decisão do dono, 26/11/2026, H-53, H-55)
- [x] **(teste primeiro)** CPF só com dígito válido, nascimento só no passado, nada quando não leu nenhum campo (`packages/core/src/ocr/reading.test.ts`)
- [x] Plano Pro: o leitor pede documento só com o recurso ligado (`apps/worker/src/media/read-image.test.ts`)
- [x] `contacts.document` e `contacts.birth_date`; API de sugestões da ficha, aceitar campo a campo ou descartar, sem valores na auditoria (`apps/api/src/customers/readings.test.ts`)
- [x] Ficha do cliente: "Dados lidos de um documento"
- Pronto quando: os testes acima passam.

### REC-03c Resumo de pedido médico e exame (decisão do dono, 26/11/2026, H-53)
- [x] **(teste primeiro)** Resumo curto e factual; vazio não é guardado; tipo desligado não passa (`packages/core/src/ocr/reading.test.ts`)
- [x] Pro, desligado por padrão: o leitor só pede exame depois que o dono liga (`apps/worker/src/media/read-image.test.ts`)
- [x] `GET/DELETE /api/customers/:id/exams` só para dono e profissional, fora da auditoria e das sugestões de documento (`apps/api/src/customers/readings.test.ts`)
- [x] Ficha: "Pedidos médicos e exames" com "Apagar"
- [x] CLAUDE.md, spec 06 (art. 11, provedor, retenção), aviso ao paciente e política de privacidade na versão 1.1
- Pronto quando: os testes acima passam.

### REC-04 Retorno, lembrete reforçado e botões (decisão do dono, 07/12/2026, H-104 a H-106)
- [x] **(teste primeiro)** Regra de risco de falta e plano com o lembrete extra (`packages/core/src/reminders/risk.test.ts`, `plan.test.ts`); escolha dos templates com botões (`templates.test.ts`)
- [x] Chaves `return_alert`, `no_show_risk_reminder`, `reminder_buttons` no catálogo e no enum (migração `20270107100000`); `services.return_after_days` com limite de 7 a 365 (`20270107100100`)
- [x] Agendar grava o lembrete reforçado só com o recurso ligado (`packages/db/src/reminders/schedule.test.ts`); o envio cancela o reforçado de quem já confirmou
- [x] Botões: template com botões fora da janela e mensagem interativa dentro, só no canal oficial; QR code mantém o texto (`apps/worker/src/reminders/reminders.test.ts`, `packages/channels/src/cloud-api/client.test.ts`); o toque cai no fluxo do CONFIRMAR digitado (resposta gravada como texto)
- [x] Alerta de retorno: varredura com opt-in de marketing, canal oficial, controle da IA, uma vez por ciclo (`apps/worker/src/leads/return-alert.test.ts`); campo por serviço na API e no painel (`apps/api/src/setup/setup-routes.test.ts`); três cartões em Recursos
- [ ] Cadastrar e aprovar na Meta: `alerta_retorno` (MARKETING), `lembrete_agendamento_botoes`, `lembrete_confirmacao_reforcado`, `lembrete_confirmacao_reforcado_botoes` (UTILITY)
- [ ] Adiado: link "adicionar à agenda" (.ics); não há rota simples que sirva o arquivo
- Pronto quando: os testes acima passam.

### REC-04 Alerta de retorno, lembrete reforçado e botões (decisão do dono, 07/12/2026, H-104 a H-106)
- [x] **(teste primeiro)** Regra de risco de falta (`packages/core/src/reminders/risk.test.ts`) e plano com lembrete extra (`plan.test.ts`)
- [x] Recursos `return_alert`, `no_show_risk_reminder`, `reminder_buttons` (migração `20270107100000`); `services.return_after_days` (migração `20270107100100`)
- [x] `scheduleMessages` grava o lembrete reforçado com o recurso ligado (`packages/db/src/reminders/schedule.test.ts`)
- [x] Envio com botões no canal oficial (template e mensagem interativa) e texto no QR (`apps/worker/src/reminders/reminders.test.ts`, `packages/channels/src/cloud-api/client.test.ts`)
- [x] Varredura do alerta de retorno com as regras de consentimento da reativação (`apps/worker/src/leads/return-alert.test.ts`)
- [x] Serviços: campo "Lembrar o cliente de voltar"; Recursos: três cartões
- [ ] Cadastrar e aprovar na Meta: `alerta_retorno` (marketing) e os templates de botões e reforçado (os de lembrete saem no Embedded Signup)
- [ ] Adiado: link .ics "adicionar à agenda" (sem rota simples para servir o arquivo)

### PRE-01 Pré-cadastro do paciente pelo WhatsApp (pesquisa 09 #15, decisão do dono, 07/12/2026, H-110)
- [x] **(teste primeiro)** Data de nascimento só real e no passado; campos que a ficha ainda não tem (`packages/core/src/preregistration.test.ts`)
- [x] Migrations à mão: valor `patient_preregistration` em `FeatureKey`; `contacts.heard_from` (enum `HeardFrom`) e `tenants.preregistration_fields` (enum `PreregField`); `contacts.birth_date` já existia
- [x] Ferramenta `registrar_cadastro_do_contato`: só os campos permitidos, valores inválidos descartados, nome com filtro de saúde; prompt pergunta uma vez, depois do agendamento, só para paciente novo (`apps/worker/src/agent/preregistration.test.ts`, `packages/ai/src/agent/prompt.test.ts`)
- [x] `GET/PUT /api/assistant/preregistration` só o dono muda, auditado, fora do catálogo é 400 (`apps/api/src/assistant/preregistration-routes.test.ts`)
- [x] Painel: Assistente › Cadastro do paciente novo; Recursos; cartão "Como os novos pacientes conheceram você" em Resultados (`byHeardFrom`, `results-reconciliation.test.ts`)
- [x] Spec 01, 04, 10 e H-110

### CFG-01 Configurar falando (pesquisa 09 #21, decisão do dono, 07/12/2026, H-109)
- [x] **(teste primeiro)** Mudança só aceita com número na frase, id da lista, folga futura, faixas válidas; antes e depois; pedido igual ao do formulário (`packages/core/src/config-text/config-text.test.ts`)
- [x] Rota `config_text` no `routing.ts` (Luna, reserva Haiku) e modelo falso nos testes, sem chamada paga
- [x] `POST /api/config-by-text/propose` (não escreve) e `/apply` (mesmas rotas dos formulários, auditoria própria sem a frase); só o dono; "não entendi" com links (`apps/api/src/config-text/config-text.test.ts`)
- [x] Painel: Conta › Configurar falando, lista antes e depois, Aplicar e Descartar
- [x] Spec 10 e H-109
### REC-05 Cobrança de sessão e pacote pela chave Pix (decisão do dono, 07/12/2026, H-107) [removido em 09/12/2026, H-154]
- [x] **(teste primeiro)** Cobrança, "Recebi", desfazer, pacote criado e removido, cancelada não paga (`packages/db/src/charges/charges.test.ts`)
- [x] Migrations `session_charges` (RLS) e recurso `session_pix_charge` (Agenda); linha de fixture no teste de isolamento
- [x] API: gerar, listar, enviar na conversa, confirmar, desfazer, cancelar (`apps/api/src/charges/charges.test.ts`)
- [x] Ferramenta `enviar_pix_de_pagamento` com o código escrito por código (`apps/worker/src/agent/charge-tool.test.ts`)
- [x] Painel: "Cobrar por Pix" na ficha e no atendimento; "Cobranças para confirmar" em `/sinais`; recurso em Recursos
- [~] Comprovante por imagem casado com a cobrança (cancelado, H-154)
- Pronto quando: os testes acima passam.

### REC-06 Resumo do dia para o profissional (decisão do dono, 07/12/2026, H-108)
- [x] **(teste primeiro)** Contagens, texto sem nome, recurso desligado, dia vazio e horário padrão 07:30 (`apps/worker/src/agenda/daily-summary.test.ts`)
- [x] Migrations `daily_summary_minute` e recurso `daily_summary` (Essencial, desligado por padrão); fila `agenda.daily_summary` na mesma varredura do resumo noturno
- [x] Conta > Avisos: horário do resumo; Recursos: cartão "Resumo do dia de manhã"
- [ ] Versão por WhatsApp para o número do profissional (adiada: falta modelo UTILITY e endereço sem conversa, ver H-108)
- Pronto quando: os testes acima passam.

## Fase 7 — Outros segmentos (decisão do dono, 09/12/2026, H-157)

Plano e ondas em [SEGMENTOS.md](SEGMENTOS.md). Preço não muda. Sem chamada paga de IA sem autorização do dono: as baterias rodam com `--free`.

### SEG-00 Pesquisa e escolha da ordem
- [ ] Rodar o prompt do Anexo A de SEGMENTOS.md no GPT e na nossa pesquisa; juntar as duas tabelas, conferindo as fontes
- [ ] Dono escolhe a ordem dentro das ondas e decide o nome (H-30) e o nome das ferramentas
- Pronto quando: ordem e decisões registradas em SEGMENTOS.md e no README da spec.

### SEG-01 Vocabulário do segmento em todo texto (Onda 1)
- [ ] **(teste primeiro)** Painel, mensagens fixas do worker e prompt usam `policy.vocabulary` e um dicionário de termos (atendimento, consulta, sessão); sem política, "paciente" (mais conservador)
- [ ] Ferramentas e campos do modelo com nomes neutros, se o dono decidir (SEG-00); fitas do lab regravadas no modo grátis
- [ ] Varredura: nenhum "paciente" ou "consulta" literal fora do dicionário (teste que procura no código)
- Pronto quando: os testes passam e o simulador com o template `salao-de-beleza` não mostra termo de saúde.

### SEG-02 Bateria e gabarito por segmento
- [ ] Cenários do lab parametrizados pelo template; 10 a 15 cenários próprios por segmento da onda (preço, escolha de profissional, urgência do segmento, termo proibido)
- [ ] `pnpm eval:fidelity --free --segment <id>` com relatório por segmento
- Pronto quando: a bateria grátis roda para quiropraxia, estética e salão, e o relatório sai por segmento.

### SEG-03 Página e textos do segmento
- [ ] Página por segmento no site (`apps/site`), com a conta de atendimentos que pagam o plano, sem preço novo
- [ ] Demonstração com o template do segmento; textos legais sem dado de saúde para `sensitivity = none`
- [ ] Norma do conselho ou da categoria revisada e registrada na política, antes de abrir o segmento
- Pronto quando: as páginas da Onda 1 estão no ar e o build do site passa.

### SEG-04 Vários serviços no mesmo horário (Onda 2)
- [ ] **(teste primeiro)** Agendamento com lista de serviços: duração somada, preço somado só de valores cadastrados, profissional que faz todos
- [ ] Migração com tabela de itens do agendamento (RLS e teste de isolamento); lembrete e relatório leem os itens
- [ ] Ferramentas `consultar_horarios` e `agendar` aceitam a lista; validação de saída confere a soma
- Pronto quando: os testes passam e o cenário "corte + barba" da bateria grátis aprova.

### SEG-05 Regra própria do segmento (Onda 2)
- [ ] Campo `rules` de texto curto na política, escrito por nós e revisado (ex.: teste de mecha antes de química), entrando no prompt só daquele segmento
- Pronto quando: teste do prompt mostra a regra só no segmento dela.

### SEG-06 Dependente atendido (Onda 3, só com demanda)
- [ ] Spec primeiro: cadastro de dependente (pet, filho) ligado ao contato, atributos por template, dado mínimo
- Pronto quando: spec aprovada pelo dono; código só depois.

### SEG-07 Turma com vagas (Onda 3, só com demanda)
- [ ] Spec primeiro: horário com capacidade, reserva de vaga, lista de espera por turma
- Pronto quando: spec aprovada pelo dono; código só depois.

## Fase 8 — Vendas: prova de valor e prospecção (decisão do dono, 09/12/2026)

Plano em `founder/comercial/`. Primeiro público: quiropraxia e acupuntura. Portões de prontidão em `founder/comercial/04-prontidao.md`.

### VEN-01 Diagnóstico pela conversa exportada (página pública)
- [x] **(teste primeiro)** Leitor do .txt exportado do WhatsApp, reaproveitando o importador: mensagens com o consultório fechado, mediana da primeira resposta, pedidos de horário sem resposta por mais de 2 h
- [x] Página no site que lê o arquivo só no navegador: nada enviado, nenhum modelo de IA, só contagens e a conta com suposição editável
- Pronto quando: o teste do leitor passa com conversa fictícia e a página funciona sem nenhuma requisição de rede ao abrir o arquivo.

### VEN-02 Mensalidade contra valor trazido
- [x] **(teste primeiro)** "Este mês o assistente trouxe R$ X; sua mensalidade é R$ Y", com "Como calculamos"; abaixo de 5 casos, só a contagem
- [x] Início, Resultados e relatório semanal
- Pronto quando: os testes do cálculo e do relatório passam.

### VEN-03 Atribuição de lista de espera e de retorno
- [x] **(teste primeiro)** Agendamento vindo da oferta da lista de espera e agendamento até 14 dias depois de mensagem de retomada, retorno ou recuperação, contados à parte do valor recuperado
- Pronto quando: os testes passam e Resultados mostra as duas linhas.

### VEN-04 Pesquisa de possíveis clientes (só se o ciclo manual funcionar)
- [ ] Script interno (`scripts/`) que busca negócios por categoria e cidade numa API de mapas e preenche os campos públicos da ficha de `founder/comercial/02-prospeccao.md`; saída fora do repositório
- [ ] Estimativa de custo da API e autorização do dono antes de rodar
- Pronto quando: o dono aprovar o custo e o script gerar a planilha de uma cidade.

### VEN-05 Quiropraxia e acupuntura juntas na bateria (e saída dos cenários de Pix do paciente)
- [x] Cenários com as duas áreas no mesmo negócio (serviço de cada uma, pacote, urgência das duas políticas)
- [x] Tirar da bateria os cenários de Pix do paciente (família D), removido em 09/12/2026
- Pronto quando: os cenários passam na bateria grátis.

### VEN-06 Página de quiropraxia e acupuntura
- [x] Página no site com o serviço real do piloto (autorizado em 26/11/2026), calculadora preenchida com o valor da sessão e conversas de exemplo das duas áreas (dados fictícios)
- Pronto quando: o build do site passa e a página está no sitemap.

### VEN-07 Número de WhatsApp de demonstração (precisa de decisão do dono)
- [ ] Consultório fictício atendendo num número próprio, aberto só por link com código de convite, com limite de mensagens por pessoa e teto de gasto mensal
- Pronto quando: o dono aprovar o teto de gasto; sem isso, a demonstração segue ao vivo com o fundador.
