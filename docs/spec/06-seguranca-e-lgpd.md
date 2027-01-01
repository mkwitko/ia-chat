# 06 — Segurança, privacidade e conformidade

Fontes: [pesquisa 01](../research/01-meta-whatsapp-compliance.md). Esta seção não substitui parecer jurídico. Vários pontos da pesquisa ficaram sem verificação e estão marcados (nv).

## Papéis na LGPD

- O profissional é o **controlador** dos dados dos pacientes. Nós somos **operador** (nv quanto ao detalhamento no guia da ANPD).
- Somos controladores dos dados dos nossos clientes (cadastro, cobrança).
- Provedores de LLM, transcrição, banco e armazenamento são suboperadores, inclusive o intermediário Vercel AI Gateway e o Langfuse Cloud (região UE, recebe só metadados dos traços, sem conteúdo de mensagem). A lista é pública e versionada.

## Dados de saúde

Mensagem de paciente a profissional de saúde pode conter dado sensível mesmo quando ninguém pede. Conduta:

| ID | Regra |
|---|---|
| RN-20 | O assistente pode perguntar a queixa (o que incomoda e há quanto tempo) (decisão do dono, 25/11/2026), sem insistir e sem avaliar. Antes era proibido; o risco (dado sensível pela LGPD, art. 11) fica aceito pelo dono. O aviso de privacidade da primeira mensagem (M-01) deve citar que a queixa pode ser perguntada |
| RN-21 | Informação de saúde que o paciente envia, espontaneamente ou porque o assistente perguntou, fica só no texto da mensagem. Não é extraída para campos de cadastro, CRM, resumos de longo prazo ou relatórios. Exceções deliberadas do dono: o resumo factual de pedido médico ou exame enviado em foto (26/11/2026, H-53, ver "Leitura de imagens") e as respostas da anamnese, dadas num formulário próprio e nunca pelo chat (03/12/2026, H-81, ver "Anamnese") |
| RN-22 | Imagens e documentos não vão ao modelo da conversa. Um modelo de visão lê a imagem ou o PDF do paciente e diz só o tipo do arquivo; do comprovante, também o valor e a data (decisão do dono, 01/01/2027, H-309). O modelo da conversa e o Jev recebem só o tipo; o valor e a data entram numa resposta escrita em código. Os campos de documento e o resumo de exame só são lidos com o recurso ligado (26/11/2026, H-53), viram sugestão ao profissional e nunca voltam ao modelo da conversa |
| RN-23 | Relatórios e análises trabalham com metadados e categorias administrativas |
| RN-23a | Memória operacional (JOR-03, H-127): do que o paciente diz, só período, dias e serviço de interesse são guardados (`contact_facts`), em lista fechada e coluna tipada (nunca texto, nunca saúde), com origem e validade de 180 dias; apagados com o pedido de exclusão (RF-61) e com o tenant encerrado |
| RN-24 | Traços de IA não levam conteúdo (mensagem, prompt, resposta, estado, argumentos de ferramenta); só metadados |

## Leitura de imagens (H-53)

Decisão do dono, 26/11/2026. Recursos `ocr_id_card` e `ocr_medical_request` (Pro; o de exame nasce desligado), ver [01](01-produto-e-planos.md), "Recursos".

- Tipo do arquivo (H-309): toda imagem e PDF de até 5 MB enviado pelo paciente com o assistente na conversa. O tipo, e o valor e a data do comprovante, ficam em `messages.media` e são apagados com a mídia.
- Campos de documento e resumo de exame: só com o recurso ligado; sem ele o modelo é instruído a não preencher, e o código descarta. Chamada pelo nosso `packages/ai` (Vercel AI Gateway, sem retenção, sem treino); o traço da chamada não grava a imagem nem a resposta (`recordInputs` e `recordOutputs` desligados).
- O resultado é uma sugestão em `image_readings` (RLS), vista só no painel. Nada é feito sozinho. A leitura do comprovante voltou em 01/01/2027 só para responder ao paciente (H-309): não casa com cobrança e não confirma pagamento.
- Documento (RG, CNH, carteirinha): nome, CPF (só com dígito verificador válido) e nascimento (só data passada) viram sugestão na ficha; o profissional aceita campo por campo. A auditoria guarda só quais campos, nunca os valores.
- Pedido médico ou exame (recurso `ocr_medical_request`, Pro, **desligado até o dono ligar**): resumo factual de até 400 caracteres (tipo de documento, o que foi pedido ou examinado, data), sem interpretação. É dado sensível (LGPD, art. 11). Base legal: tutela da saúde, em procedimento realizado por profissional de saúde (art. 11, II, "f"), a mesma da queixa; o paciente é informado no aviso de privacidade (versão 1.1). Só o dono e o profissional veem, na ficha do cliente (`GET /api/customers/:id/exams`); a recepção não. "Apagar" exclui na hora (`DELETE`), e a auditoria registra só que foi apagado. O assistente não comenta o conteúdo: ao modelo da conversa chega só "[arquivo: pedido médico ou exame]".
- A imagem vai ao provedor de IA só para essa leitura, pelo Vercel AI Gateway com retenção zero, sem treino, nas mesmas cláusulas-padrão de transferência internacional da conversa.
- Nunca entra em outro prompt, resumo, relatório ou log. O log da leitura leva só ids e o nome do erro.
- Apagada junto com a mídia da mensagem (H-34, 90 dias depois da última mensagem da conversa), e na hora com a conversa ou o consultório.

## Anamnese (H-81)

Decisão do dono, 03/12/2026. Exceção à RN-21, com as mesmas cercas do resumo de exame:

- **Desligada por padrão.** O profissional liga em Assistente › Anamnese, escolhe as perguntas (prontas por área, editáveis, até 12) e quando o cliente recebe: depois do primeiro agendamento ou só pelo link que ele mesmo manda.
- **Formulário, nunca chat.** O assistente manda uma única mensagem fixa em código (o propósito, "pode pular" e o link), uma vez por cliente, só para quem nunca foi atendido, pelo caminho dos envios ativos (opt-out, controle da IA, janela de 24 h). As respostas vão direto do formulário para a API: nunca entram no texto da conversa nem no contexto do modelo.
- **Consentimento e escolha.** A página abre explicando para que servem as perguntas e que são opcionais; "Prefiro não responder" fecha sem enviar nada além da recusa; cada pergunta tem "Pular".
- **Link.** Token `<tenant>.<segredo>` no fragmento da URL (o navegador não o manda ao servidor, e a pré-visualização do WhatsApp também não), enviado à API no corpo; só o hash do segredo fica no banco; vale 7 dias e uma resposta.
- **Guarda.** `anamnesis_forms` (RLS), respostas cifradas com AES-256-GCM (`HEALTH_DATA_KEY`, 32 bytes, fora do repositório). Sem a chave, nenhum link é feito ou enviado e nada é coletado.
- **Acesso.** Só o dono e o profissional, na ficha do cliente (`GET /api/customers/:id/anamnesis`); a recepção não. Cada leitura com resposta grava na auditoria quem leu e de qual cliente, nunca o conteúdo.
- **Nunca** entra em prompt, resumo, relatório, exportação ou log. O assistente tem a regra de não comentar nem interpretar respostas (e não as vê), e a validação da saída barra leitura de respostas.
- **Retenção.** 90 dias depois de enviadas (link sem resposta: 90 dias depois de criado), na rotina diária da retenção; na hora pelo "Apagar" da ficha, pelo pedido de exclusão do cliente (RF-61) e com o consultório encerrado. Escolhemos 90 dias, como H-53, e não o prazo do cadastro: este canal não é prontuário; o profissional leva ao prontuário dele o que precisar guardar.
- **Base legal:** tutela da saúde, em procedimento realizado por profissional de saúde (art. 11, II, "f"); o paciente é informado no aviso (versão 1.2, item 3.4).

## Link para marcar (H-83)

Link pessoal de um cliente, não página aberta: token no fragmento da URL e no corpo das chamadas (nunca em caminho ou consulta que o log guarda), só o hash do segredo no banco (`booking_links`, RLS), 7 dias, um agendamento vivo por link, 120 chamadas públicas por endereço por hora. A página mostra só o nome do consultório, serviços e horários livres: nenhum dado do cliente. Logs nunca levam o token nem dado do cliente; a auditoria guarda só que o link foi feito e para qual contato (id). Com `META_TOKEN_KEY` o segredo é derivado (HMAC) do id do link para o mesmo link poder ser reenviado; sem a chave, aleatório. Os links saem com o consultório encerrado.

## Transferência internacional

Nenhum provedor de LLM processa integralmente no Brasil. Por isso:

- Contrato com cada provedor com as cláusulas-padrão contratuais da ANPD (Resolução 19/2024), obrigatórias para esse tipo de envio.
- Aviso de privacidade do profissional (modelo fornecido por nós) informa o uso de assistente virtual e o processamento fora do país.
- Opção de não retenção de dados ativada nos provedores que a oferecem.
- Nunca usar tier gratuito ou modalidade em que o provedor treina com os dados.

## Transparência com o paciente

- Primeira mensagem de cada conversa nova identifica o assistente virtual. A Resolução CFM 2.454/2026 garante ao paciente o direito de saber do uso de IA; adotamos a regra para todas as especialidades.
- O perfil do WhatsApp Business ou a primeira mensagem traz link para o aviso de privacidade do profissional.
- Paciente pode pedir atendimento humano a qualquer momento.

## Voz clonada

Decisão de 24/11/2026: ofertar como módulo pago na Fase 5, restrito à voz do próprio profissional titular da conta. Isso resolve o direito sobre a voz e dispensa parecer jurídico como bloqueio. Não há lei específica e o Marco Legal da IA seguia pendente na pesquisa, então ficam duas condições de produto:

- termo de consentimento aceito no painel, com a amostra gravada pelo próprio profissional logado; nunca a voz de terceiro;
- o paciente continua informado de que fala com um assistente virtual. A identificação da primeira mensagem vale para áudio.

Antes disso, o módulo de voz usa voz padrão.

## Regras por especialidade

Ver `specialty_policies` em [01](01-produto-e-planos.md). A divulgação de preço é o ponto mais sensível: permitida pelo CFM, vedada pelo CFN, restrita pelo COFFITO, não verificada para CFO e CFP. A responsabilidade pelo cumprimento da norma do conselho é do profissional e isso consta no contrato; ainda assim, o padrão de cada especialidade nasce conservador.

## Contrato com o cliente

O contrato de operador precisa cobrir, no mínimo: objeto e finalidade do tratamento; instruções do controlador; lista de suboperadores e como é alterada; transferência internacional; medidas de segurança; prazo de comunicação de incidente (a ANPD exige comunicação em 3 dias úteis; nosso prazo ao controlador deve ser menor); atendimento a direitos dos titulares; devolução e eliminação ao término; responsabilidade do profissional pelas regras do conselho e pelo conteúdo cadastrado.

## Direitos dos titulares e retenção

| ID | Requisito |
|---|---|
| RF-60 | Exportar todos os dados de um contato em formato legível, pelo painel: um arquivo de texto, na ficha do cliente (H-254). Anamnese e resumos de exame não entram (H-81, H-53) |
| RF-61 | Eliminar um contato: apaga mensagens, mídia e cadastro; mantém registros financeiros e de auditoria sem conteúdo de conversa. Na ficha do cliente, "Pedidos sobre os dados desta pessoa" (H-254); com horário marcado, o painel pede para cancelar antes. Só dono e profissional |
| RF-62 | Retenção configurável de mensagens e mídia por tenant (padrão: texto e mídia 90 dias após a última mensagem da conversa, H-34), com job de expurgo (implementado: ver "Retenção do texto das mensagens") |
| RF-63 | Encerramento de conta: exportação disponível por 30 dias, depois eliminação completa |
| RF-64 | Registro de consentimento e de opt-out por contato, com data e origem |

**Histórico importado da coexistência (E-24b, H-46, H-49).** O que a Meta manda (contatos e textos) não entra direto: espera em `import_contacts` e `import_messages` (RLS, teste de isolamento) até o dono escolher quem vira cliente e de quem vêm as mensagens. O texto na espera existe só até a decisão e no máximo 7 dias (rotina diária `retention.import_staging`); a confirmação e "Descartar tudo" apagam o que sobrou. Quem não foi escolhido nunca vira cliente nem tem mensagem guardada; o que entra não leva consentimento (a pessoa não escreveu para nós) e as mensagens trazidas seguem a retenção de H-34. A prévia de mensagens na tela de revisão é só do dono e não é registrada em log.

**Retenção do texto das mensagens (H-34, implementada).** Uma rotina diária do worker (`retention.message_text`, 03:50 de São Paulo) apaga o conteúdo das conversas cuja última mensagem tem mais de `MESSAGE_TEXT_RETENTION_DAYS` (90) dias: `messages.text` e `messages.media` viram nulos, `messages.redacted_at` marca o momento, o objeto de mídia no R2 é apagado (`MediaStore.delete`) e o resumo da conversa (`conversations.summary`) também. Ficam autor, tipo, horário e status. Roda por tenant em `withTenant`, em lotes (cada lote em transação própria, para a chamada ao R2 não segurar transação), é idempotente (só pega `redacted_at` nulo) e só limpa a linha depois de o R2 confirmar o apagamento; se o R2 recusar, o tenant é pulado, um alerta sai só com o identificador e o dia seguinte tenta de novo. O log traz só as contagens (mensagens, mídias, resumos). No painel a mensagem apagada aparece como "Mensagem apagada pela política de retenção" (na lista de conversas, "Mensagem apagada"). A lista de perguntas sem resposta e a base de conhecimento não são tocadas: o texto livre do modelo só é gravado depois do juízo de saúde (H-34). Os backups do R2 seguem o ciclo de 4 backups completos (cerca de 28 dias). A mesma rotina apaga os webhooks crus (`inbound_events`, que repetem o texto) 14 dias depois de recebidos; o prazo só existe para reprocessar uma falha, e a Meta reenvia por até 7 dias (H-246). O encerramento da conta apaga os arquivos do R2 antes das linhas, e um teste exige que toda tabela com `tenant_id` seja apagada ou mantida de propósito.

**Autodiagnóstico (H-175, H-176).** `tool_calls` (nome da ferramenta, resultado e código de erro, nunca entrada, saída nem mensagem de exceção) é podada a cada rodada do `diagnosis.sweep` e guarda 14 dias; `diagnoses` guarda só contagens, códigos, ids e horários, sem nome nem conteúdo. As duas têm `tenant_id`, RLS e teste de isolamento, e saem com o consultório encerrado. O operador lê só tipo, gravidade e contagem por consultório (RN-35, `GET /api/operator/diagnoses`).

**Eliminação de conta encerrada (RF-63, implementada na E-26).** Uma rotina diária do worker (`retention.tenant_deletion`, 03:30 de São Paulo) apaga os dados de negócio do tenant 30 dias depois de a conta ser encerrada: status `cancelled` (relógio em `tenants.cancelled_at`, preenchido por gatilho sempre que o status vira `cancelled`) ou teste terminado sem assinatura (`restricted` com `trial_ended_at`, RF-88). A exclusão roda em `withTenant`, uma transação por tenant, e é idempotente (`tenants.data_deleted_at`). Apagados: mensagens, conversas, contatos, agenda, pagamentos, canais (e os tokens cifrados), conhecimento, equipe, assinaturas push, integração de agenda e a conta de usuário de quem só pertencia a esse tenant. `consent_events` e `contact_stage_events` são só de inserção para o papel da aplicação; a função SQL `erase_closed_tenant_events` (migration `erase_append_only`) é o único caminho para apagá-los e recusa tenant com conta aberta. Ficam, sem conteúdo de conversa: `audit_log` (RN-07), `usage_counters` e a linha do tenant, anonimizada (nome, `slug`, documento, logo e metadados). Os backups do R2 mantêm os dados apagados até saírem da retenção (4 backups completos, cerca de 28 dias); isso entra no aviso de privacidade. A falha de um tenant gera alerta só com o identificador e a rotina tenta de novo no dia seguinte.

O prazo de guarda de prontuário não se aplica aqui: o sistema não é prontuário (nv). Deixar isso explícito nos termos.

## Segurança técnica

| ID | Requisito |
|---|---|
| RN-30 | Isolamento por RLS conforme [02](02-arquitetura.md), com teste automatizado por tabela |
| RN-31 | Tokens de terceiros (Meta, Google, Asaas) cifrados em repouso com chave fora do banco; nunca em log; a chave da subconta Asaas de cada consultório (H-210) usa `PAYMENTS_TOKEN_KEY` (AES-256-GCM como o token do Google) e o token do webhook dela fica só como hash (sha256) |
| RN-32 | Webhooks: validação de assinatura, limite de taxa na borda, idempotência |
| RN-33 | Painel: sessão com cookie seguro, segundo fator opcional no início e obrigatório para o plano Clínica, bloqueio após tentativas |
| RN-34 | Papéis: dono, profissional, recepcionista. Recepcionista não vê cobrança nem altera integrações |
| RN-35 | Acesso do operador da plataforma a um tenant exige motivo, é temporário e gera auditoria visível ao cliente. **Dispensada pelo dono em 21/12/2026 para a visão de depuração do operador (H-209):** sem motivo nem prazo, painel completo como o dono; resta uma linha de auditoria por abertura (`operator.tenant_read`) |
| RN-36 | Mídia no R2 em caminho por tenant, acesso só por URL assinada de curta duração |
| RN-37 | Backups diários e recuperação em ponto no tempo; teste de restauração a cada trimestre |
| RN-38 | Logs sem conteúdo de mensagem. Conteúdo fica só no banco. A verificação por afirmação (FID-04) registra só contagens por categoria e suporte (`agent.claims`) e nomes de violação; o livro de evidências fica em memória |
| RN-39 | Segredos em cofre do provedor de execução; rotação documentada |
| RN-40 | Ambiente de teste nunca usa dados reais de pacientes |

## Resposta a incidente

Escrito em [`docs/ops/incidentes.md`](../ops/incidentes.md). Procedimento antes do primeiro cliente pagante: quem decide, como isolar, como avaliar o alcance por tenant (a auditoria e o RLS permitem), modelo de comunicação ao controlador e à ANPD.
