# 01 — Produto e planos

## Visão

Recepção digital por WhatsApp para profissionais de saúde autônomos no Brasil. Atende o paciente na hora, responde dúvidas administrativas, agenda, lembra e cobra. Cada profissional é uma configuração; não existe código por cliente.

## Usuários

| Persona | O que precisa |
|---|---|
| Profissional (dono da conta) | Não perder paciente por demora, não gastar tempo com perguntas repetidas, assumir a conversa quando quiser |
| Paciente | Resposta rápida, horário, preço, endereço, sem instalar nada |
| Recepcionista (plano Clínica) | Inbox compartilhado, transferência entre profissionais |
| Operador da plataforma (nós) | Onboarding, suporte, custos por cliente, qualidade |

## Limites do produto

- **Identidade, escolhida por cliente** (decisão do dono em 24/11/2026, `tenants.identity_mode`):
  - `assistant` (padrão): apresenta-se como assistente virtual do profissional na primeira mensagem de cada conversa nova.
  - `clinic`: fala como a recepção do consultório ("aqui é do consultório"), no tom do profissional, sem anunciar que é IA.
  - `professional`: fala em nome do profissional, em primeira pessoa, sem se apresentar como assistente. O dono escolheu oferecer este modo ciente dos riscos: o paciente pode contar sintoma ou urgência achando que o profissional leu; a transparência exigida pela LGPD e pelo Código de Defesa do Consumidor pesa contra enganar o paciente (não verificado com advogado); e a descoberta prejudica a reputação do profissional.
  - Em todos os modos: perguntado diretamente se é robô, assistente ou o próprio profissional, diz a verdade; urgência e transferência avisam o profissional de verdade (a notificação real entra na E-16 e é bloqueio antes de qualquer paciente real; até lá, nenhuma mensagem promete esse aviso); nunca diz que leu, avaliou ou vai tratar algo de saúde.
- O assistente trata só de assuntos administrativos. Não diagnostica, não avalia sintoma, não orienta tratamento. Pode perguntar a queixa (o que incomoda e há quanto tempo), para o profissional chegar preparado (decisão do dono, 25/11/2026).
- Preço, horário, agendamento e pagamento vêm de dados estruturados. O modelo não é fonte desses dados.
- Urgência ou sofrimento intenso: o assistente orienta procurar atendimento de emergência (SAMU 192) e notifica o profissional.

## Requisitos funcionais do MVP (cliente piloto)

| ID | Requisito |
|---|---|
| RF-01 | Responder a primeira mensagem do paciente em até 30 segundos, a qualquer hora |
| RF-02 | Informar serviços e valores cadastrados, quando a política da especialidade permitir |
| RF-03 | Mostrar horários livres conforme regras de disponibilidade e agenda |
| RF-04 | Agendar, remarcar e cancelar, com confirmação explícita do paciente antes de gravar |
| RF-05 | Enviar endereço e instruções de chegada cadastradas (texto livre do profissional, ex.: campainha ao lado do portão grande) |
| RF-06 | Pausar quando o profissional responde pelo celular ou clica em "assumir"; retomar só por ação explícita ou expiração configurada |
| RF-07 | Transferir para o profissional quando não souber responder, quando o paciente pedir ou em caso de urgência |
| RF-08 | Transcrever áudios do paciente e responder em texto |
| RF-09 | Enviar confirmação do agendamento e lembrete antes da consulta |
| RF-10 | Painel web: inbox, agenda, configurações, uso do mês |
| RF-11 | Onboarding guiado: conectar WhatsApp, conectar Google, cadastrar serviços, horários, endereço e tom de voz |
| RF-12 | Registrar custo de IA e mensagens por cliente e por conversa |
| RF-13 | Nível de autonomia por cliente: **automático** (o assistente responde), **aprovar antes de enviar** (o assistente redige, o profissional aprova, edita ou descarta com um toque; sem aprovação em tempo configurável, nada é enviado e o profissional é lembrado) e **desligado** (sem IA: só inbox, mensagem fixa de ausência, confirmações e lembretes). Cliente novo começa em "aprovar antes de enviar" |
| RF-14 | Modo férias: o profissional informa o período; o assistente avisa os pacientes e só oferece horários depois dele |
| RF-15 | Agenda do dia seguinte enviada ao profissional toda noite, em horário configurável, pelo WhatsApp ou por notificação do painel |
| RF-16 | Onboarding pelo histórico (opcional, primeiro a cortar se o prazo apertar): com autorização do profissional, sugerir perguntas frequentes e tom de voz a partir das conversas sincronizadas. Mensagens com informação de saúde são descartadas antes da extração; nada entra na base sem aprovação dele |

Não existe um segundo produto "sem IA" com menu de opções. O nível "desligado" reaproveita as partes determinísticas que já existem e serve a quem quer só lembretes, a quem está inadimplente ou acima do teto, e como contingência se os provedores de IA caírem.

Fora do MVP: follow-up, reativação, pedido de avaliação, CRM, resposta em áudio, vários profissionais, documentos, telefonia.

## Planos

A estrutura proposta no master prompt faz sentido com três ajustes:

1. **Agenda, lembrete e confirmação ficam em todos os planos** (decisão do dono, 08/12/2026, H-116: antes ficavam no Agenda, e o Essencial só respondia). A lista de espera e o saldo de pacotes passam do Pro para o Consultório (o plano de id `agenda`). Lista de espera exige mensagem ativa fora da janela e lógica de oferta.
2. **Agente supervisor e inteligência operacional não são itens de venda.** O cliente compra "relatório de qualidade" e "recomendações". Por dentro são tarefas em lote.
3. **Voz, documentos e telefonia são módulos adicionais**, porque o custo varia por uso e nem todo cliente quer.

| Plano | Inclui | Franquia mensal |
|---|---|---|
| Essencial | Atendimento, serviços e preços, endereço, tom de voz, base de conhecimento curta, inbox, transferência para humano, áudio do paciente, relatório básico, Google Calendar, agendar, remarcar, cancelar, confirmação, lembrete, regras de horário, resumo do dia, aprovar antes de enviar, simulador | 300 conversas |
| Consultório (id `agenda`) | Essencial + lista de espera, saldo de pacotes, descontos, pré-cadastro, botões no lembrete e lembrete extra para risco de falta | 500 conversas |
| Pro | Consultório + mensagens automáticas (alerta de retorno, reativação, pedido de avaliação, follow-up de falta e de interessado), relatório de dinheiro recuperado, leitura de documento ou carteirinha, resumo de pedido médico ou exame (desligado até o dono ligar), CRM administrativo, relatório de qualidade | 1.000 conversas |
| Clínica | Pro + vários profissionais e agendas, equipe e permissões, salas e equipamentos, relatórios por profissional | 1.000 conversas com 2 profissionais; cada profissional a mais soma 250 conversas |

Conta em `setup` (antes da 1ª parcela) não responde nada e não muda o controle (H-217); restrita, cancelada ou acima do teto só manda o aviso fixo "Recebi a sua mensagem...", sem transferir, no máximo uma vez por conversa a cada 24 h.

Conta liberada à mão pelo operador (cortesia, H-169): o plano vale por um número de meses escolhido por ele (1 a 36) e, no fim, a conta volta ao estado sem plano (restrita, assistente desligado, sem cobrança automática), até assinar pelo fluxo normal. O dono é avisado por e-mail e push 7 dias antes, 1 dia antes e no fim (H-183), e o painel mostra uma faixa nos últimos 7 dias.

"Conversa" para franquia: sequência de mensagens com o mesmo paciente sem intervalo maior que 24 horas.

### Módulos adicionais

| Módulo | Cobrança | Motivo |
|---|---|---|
| Resposta em áudio (voz padrão) | Pacote de minutos | Custo por minuto de fala |
| Documentos (base de conhecimento grande, PDFs) | Valor fixo por faixa de páginas | Custo de indexação e de contexto maior |
| Mensagens ativas (reativação, campanhas) | Repasse do custo Meta, pago pelo cliente direto à Meta | Marketing custa R$ 0,32 por mensagem |
| Profissional adicional | R$ 147 por mês, +250 conversas de franquia (`EXTRA_PROFESSIONAL` em `plans.ts`) | Só no plano Clínica, a partir do 3º profissional; os demais planos têm 1 profissional e sem adicional (decisão de 25/11/2026, `founder/pricing.md`) |
| Telefonia | Não ofertado | Incompatível com coexistência; exige segundo número |
| Voz clonada do próprio profissional | Valor fixo + pacote de minutos (Fase 5) | Exige termo de consentimento; ver [06](06-seguranca-e-lgpd.md) |

### Recursos (liga e desliga)

Decisão do dono, 26/11/2026 (H-51). Cada recurso que o dono pode ligar ou desligar tem uma chave e o plano mais baixo que o inclui; os planos acima também o incluem. O catálogo fica em `packages/core/src/features.ts` e é a única fonte para API, painel e worker.

| Chave | Recurso | Plano |
|---|---|---|
| `audio_transcription` | Entender áudios do cliente (RF-08) | Essencial |
| `ocr_id_card` | Ler documento ou carteirinha e sugerir nome, CPF e nascimento | Pro |
| `ocr_medical_request` | Resumo factual de pedido médico ou exame, só para o profissional ([06](06-seguranca-e-lgpd.md)); nasce desligado | Pro |
| `waitlist` | Lista de espera: o assistente põe o cliente na lista e oferece a vaga que abrir (M-09) | Consultório |
| `package_balance` | Saldo de pacotes na ficha, no Início e para o assistente | Consultório |
| `recovered_report` | Dinheiro recuperado em Resultados e no resumo de segunda | Pro |
| `no_show_follow_up` | Follow-up: depois de "Faltou", perguntar uma vez quando remarcar (M-09); nasce desligado | Pro |
| `lead_follow_up` | Recuperação de interessados: uma mensagem a quem parou de responder (M-10); nasce desligado | Pro |
| `review_request` | Pedido de avaliação depois de "Compareceu" (M-12); nasce desligado | Pro |
| `reactivation` | Reativar clientes: lista de quem não volta há N dias para o dono revisar e enviar um convite (H-57); nasce ligado porque nada sai sem a revisão e o envio do dono | Pro |
| `crm` | CRM administrativo: etiquetas e anotação particular em cada cliente, e filtro da lista por etiqueta (H-58) | Pro |
| `quality_report` | Relatório de qualidade da semana em Resultados (H-59): contagens por lote, sem modelo | Pro |
| `return_alert` | Alerta de retorno: convite único para voltar N dias depois do último atendimento (prazo único do consultório, H-205) ou da última sessão do pacote, no prazo que o profissional pôs no pacote (H-135); nasce desligado | Essencial |
| `satisfaction_survey` | Pesquisa de satisfação (H-134, JOR-07): depois de "Compareceu", uma pergunta com três opções (Ótimo, Bom, Poderia melhorar), sem texto guardado; "Poderia melhorar" vira aviso privado ao profissional; toda resposta recebe o link de avaliação (regras de H-48, H-189); nasce desligado | Pro |
| `no_show_risk_reminder` | Lembrete extra 48 h antes para primeira consulta, quem já faltou ou marcou com mais de 7 dias (H-105); nasce desligado | Consultório |
| `reminder_buttons` | Botões Confirmar e Remarcar no lembrete, no WhatsApp oficial (H-106); nasce desligado | Consultório |
| `patient_preregistration` | Cadastro do paciente novo (H-110): depois do primeiro agendamento o assistente pergunta uma vez nome completo, data de nascimento e como conheceu o consultório, tudo opcional e administrativo; nasce desligado | Consultório |
| `service_discounts` | Descontos que o assistente pode oferecer (H-112): regras que o dono cadastra (por serviço ou para todos; porcentagem ou valor em centavos; condição opcional em texto; ligada ou desligada). O assistente só fala de desconto que a ferramenta `consultar_descontos` devolve, com o valor final já calculado; nasce desligado | Consultório |
| `daily_summary` | Resumo do dia de manhã para o profissional (H-108): aviso no celular, só números, no horário que ele escolher (padrão 7h30); nasce desligado | Essencial |

- Planos decididos pelo dono em 26/11/2026: o Pro ganha a leitura de documento ou carteirinha e o resumo de exame. Preços sem mudança. O sinal por Pix, a leitura de comprovante e a cobrança de sessão por Pix foram removidos em 09/12/2026 (H-154).
- Decisão do dono de 08/12/2026 (H-116): o plano de id `agenda` passa a se chamar **Consultório** para quem vê (painel, site, e-mails, docs); o id interno (`PlanId.agenda`, `Plan.agenda`) não muda. Agenda, lembrete e confirmação entram no Essencial; lista de espera e saldo de pacotes descem do Pro para o Consultório. Quem já assina não perde nada.
- Decisão do dono de 30/11/2026 (H-56): um só controle por recurso. Os interruptores próprios que existiam (mensagem depois de falta, retomar quem não marcou, pedido de avaliação) viraram recursos do catálogo; lista de espera, saldo de pacotes e dinheiro recuperado passaram a respeitar o plano Pro. O relatório semanal (Essencial, "relatório básico") continua com a sua preferência de notificação em Conta, porque não depende de plano.
- Dentro do plano, o recurso nasce ligado (menos o resumo de exame, dado de saúde, e as mensagens que o assistente manda por conta própria, que nascem desligados); o dono desliga em Conta > Recursos. Fora do plano, nunca liga, e a tela mostra em que plano ele está, sem propaganda.
- Onde o recurso roda (ferramenta do agente, job do worker), o código confere `featureEnabled` antes. Rebaixar o plano desliga na hora, mesmo com escolha salva.
- Guardado em `feature_settings` (uma linha por escolha do dono, com RLS); sem linha vale o padrão do plano.

### Controle de custo imprevisível

- **Franquia por conversa, não por mensagem ou token.** É a unidade que o profissional entende.
- **Ao atingir 80% da franquia:** aviso no painel e por WhatsApp ao profissional.
- **Ao atingir 100%:** o atendimento continua. O excedente é cobrado por conversa na fatura seguinte, com teto configurável pelo cliente. Atingido o teto, o assistente passa a só avisar o paciente de que o profissional responderá em breve e notifica o profissional. Nunca deixa o paciente sem resposta. Franquias, excedente e mensalidades ficam em `packages/core/src/plans.ts` (fonte única); o teto e os avisos seguem a hipótese H-17.
- **Teto técnico por conversa:** máximo de 30 turnos do assistente e de custo de IA por conversa (valor em [04](04-agentes-e-ia.md)). Passou do teto, transfere para humano.
- **Custo da Meta:** cada cliente paga a Meta diretamente, com cartão próprio. O onboarding mostra a estimativa mensal conforme o volume informado.

### Preços

**À venda agora: os quatro planos** (decisão do dono, 30/11/2026, que substitui a de 25/11/2026 em que Pro e Clínica ficavam "em breve" e sem assinatura). Recurso de um plano que ainda não foi lançado aparece como "em breve" dentro da descrição do plano, nunca como lançado. **Decisão do dono (30/11/2026), que substitui a anterior (sem taxa e 14 dias grátis): há taxa de implantação de R$ 497,00, cobrada uma vez só, e não há teste grátis; o cliente paga desde o primeiro dia.** A taxa é paga em **2 parcelas sem juros de R$ 248,50**. **Decisão do dono (03/12/2026): taxa e mensalidade são pagas em momentos diferentes.** (1) **Contratar:** ao escolher o plano no painel, cobra-se só a taxa: a 1ª parcela vence no dia seguinte e a 2ª um mês depois, sozinha; não há mês nem assinatura ainda. Com o plano escolhido, nossa equipe faz a configuração com o cliente. (2) **Ligar o assistente** (Meu consultório): exige a 1ª parcela da taxa paga (ou a taxa já paga ou dispensada), o WhatsApp conectado e os horários; ligar cria a cobrança do primeiro mês (vence no dia seguinte) e a assinatura no Asaas, que começa um mês depois. O assistente só atende quando o pagamento do primeiro mês é confirmado (H-54). Quem já pagou a taxa (ou a teve dispensada) e não tem assinatura, como quem volta depois de cancelar, vai direto ao momento 2 ao escolher o plano. O plano de entrada é o Essencial (R$ 197/mês); os demais seguem nos preços atuais. **Garantia da implantação (decisão do dono, 30/11/2026):** se o assistente não estiver atendendo pacientes em 7 dias úteis depois do pagamento da implantação, por motivo nosso, devolvemos os R$ 497 (o que já foi pago da taxa, e a 2ª parcela é cancelada). A devolução é manual pelo operador: estorno das cobranças da taxa no Asaas e registro no histórico do consultório (procedimento em H-54). Taxa, parcelas, prazo da garantia e mensalidades ficam em `packages/core/src/plans.ts` (`SETUP_FEE`, `SETUP_FEE_INSTALLMENT`, `SETUP_GUARANTEE_BUSINESS_DAYS`, `PLANS`), fonte única do painel, da API e do site.

**Teste grátis de 7 dias (decisão do dono, 26/12/2026, H-266):** começa ao ligar o assistente, sem cartão, até 100 conversas; a IA do painel abre junto.

**Sem IA grátis antes de pagar nem de começar o teste (decisão do dono, 07/12/2026, H-114):** os preços ficam; o objetivo é confiança. Toda rota da API que chama um modelo (simulador, aprender o tom, pré-preenchimento do onboarding, sugestões de perguntas e de tom, perguntas sem resposta, geração de perguntas, configurar falando) só funciona depois da 1ª parcela da implantação paga, com a taxa paga ou dispensada, ou com a conta liberada pelo operador (status ativo); antes responde 402 `setup_fee_unpaid`. Custa dinheiro para nós, e gente se cadastraria só para usar a IA para outras coisas. O painel mostra o estado travado, em português simples, com conversas de exemplo.

O master prompt pede preço fundamentado, não inventado. A proposta com margens está em [07-custos.md](07-custos.md). Os valores são hipótese até a validação com 5 a 10 profissionais.

## Expansão por especialidade

Cada especialidade tem um registro de política (`specialty_policy`) com:

- se o assistente informa os valores do perfil (padrão: informa, na resposta em que perguntam) ou nunca informa (`pricesForbidden`: quando perguntam, diz que quem informa é o profissional e oferece passar a conversa; passa só se a pessoa aceitar). Não há opção "proativo": o assistente nunca puxa o assunto do preço. Nenhuma área proíbe hoje (02/12/2026), então o dono não escolhe isso no painel; o aviso do painel só aparece se uma área futura proibir;
- termos proibidos (ex.: promessa de resultado, "cura");
- texto de identificação do assistente;
- conduta em urgência;
- vocabulário (consulta, sessão, atendimento, avaliação).

Situação conhecida na pesquisa: CFM permite informar valor de consulta; CFN veda; COFFITO restringe; CFO e CFP não verificados. Quiropraxia não é profissão regulamentada em lei federal. Antes de abrir cada especialidade nova, revisar a norma do conselho e preencher a política.
