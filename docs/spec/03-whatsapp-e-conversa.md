# 03 — WhatsApp e ciclo da conversa

Fontes: [pesquisa 01](../research/01-meta-whatsapp-compliance.md). Itens marcados (nv) não foram confirmados em documentação oficial.

## Fatos da plataforma que moldam o desenho

| Fato | Consequência |
|---|---|
| Mensagem de atendimento custa R$ 0,035 acima de 1.000 por mês por número (desde 01/10/2026) | Uma mensagem por turno sempre que possível |
| Utility custa R$ 0,035, marketing R$ 0,3217 | Reativação é módulo com custo repassado |
| Sem forma de pagamento na Meta, a entrega para após a franquia | O painel explica a cobrança e leva ao cartão na Meta, sem checar: a Meta só mostra a forma de pagamento da WABA a parceiros BSP, e somos Tech Provider (verificado em 26/11/2026) |
| Coexistência: respostas pelo celular chegam como `smb_message_echoes` | É o gatilho principal de controle humano |
| Coexistência desconecta após cerca de 14 dias sem abrir o app | Monitorar estado da conexão e alertar |
| Coexistência no Brasil (nv) | Confirmar no onboarding do piloto antes de qualquer promessa |
| Calling API exige número fora do app Business | Telefonia fora do escopo |
| Webhook: novas tentativas por até 7 dias, duplicados possíveis, ordem não garantida (nv) | Idempotência e ordenação por timestamp do provedor |
| Assinatura HMAC-SHA256 sobre o corpo bruto | Validar antes de qualquer processamento |
| Paciente identificado por BSUID; telefone pode vir omitido | Chave do contato é o BSUID |
| URL de mídia expira em 5 minutos | Baixar e gravar no R2 imediatamente |
| Indicador de digitação dura até 25 segundos ou até a resposta | Limita o atraso total do turno |
| Limite de 250 destinatários únicos por dia fora da janela até verificar a empresa | Lembretes do piloto cabem; reativação em massa não |
| Tech Provider: 10 onboardings por 7 dias antes das verificações, 200 depois | Iniciar verificação já |
| Política da Meta exige caminho claro para atendimento humano | RF-07 é obrigatório, não opcional |

## Duas formas de conexão

Decisão de 24/11/2026: o produto oferece conexão oficial e conexão por QR code. Isso revoga, para a conexão por QR code, o princípio inicial de não usar API não oficial em produção. A oficial é o padrão e a recomendada em todo o material de venda.

| | Oficial (Cloud API) | Por QR code (não oficial) |
|---|---|---|
| Implementação | Adaptador da Cloud API | Adaptador HTTP para um gateway em contêiner separado, com motor whatsmeow (Go). Piloto: WAHA com o motor GOWS (Apache-2.0). Ver "Motor da conexão por QR code" abaixo |
| Ativação | Embedded Signup, depende das verificações da Meta | Leitura de QR code, imediata |
| Custo por mensagem | Tabela da Meta, pago pelo cliente | Nenhum |
| Risco de bloqueio do número | Baixo, dentro das políticas | Real e não mensurável: viola os termos do WhatsApp |
| Resposta do profissional pelo celular | Evento de eco da coexistência | Mensagem própria vinda de outro aparelho; mesmo evento interno `owner_echo` |
| Mensagens ativas | Templates aprovados | Só transacionais ligadas a um agendamento (confirmação e lembrete) |
| Reativação, campanhas, pedido de avaliação em massa | Sim, com opt-in | **Bloqueado pelo sistema** |
| Estabilidade | Contrato com a Meta | Pode cair para todos quando o WhatsApp muda o protocolo |

Requisitos da conexão por QR code:

| ID | Requisito |
|---|---|
| RF-27 | Termo de ciência aceito no painel antes de conectar, em linguagem direta: o número pode ser bloqueado pelo WhatsApp, sem recuperação garantida, e a escolha é do cliente. Aceite gravado em auditoria com data e usuário |
| RF-28 | Limites de envio por número: intervalo mínimo entre mensagens, teto por minuto e por dia, configurados de forma conservadora. Nenhuma mensagem para contato que nunca escreveu, exceto confirmação e lembrete de agendamento |
| RF-29 | Sessão cifrada em repouso, uma por canal, com um único processo dono por vez. Queda de sessão gera alerta e pedido de novo QR code; enquanto isso o assistente fica parado e o profissional é avisado |
| RF-29b | Versão do gateway fixada por digest e atualizada só depois de teste. Monitor de falha de conexão em massa, com aviso na página de status |
| RF-29c | Troca de conexão (QR code para oficial) preserva contatos, conversas e agendamentos. O painel oferece a migração quando a conta ficar apta à oficial |
| RF-29d | Site, anúncios e material de venda apresentam a conexão oficial. A por QR code aparece como opção dentro do onboarding, com o aviso de risco |

Identidade do contato na conexão por QR code: a biblioteca pode entregar um identificador interno no lugar do telefone. Vale a mesma regra de RF-23b: completar o registro existente, nunca duplicar.

### Motor da conexão por QR code

Decisão revista em 24/11/2026 com a [pesquisa 07](../research/07-whatsapp-nao-oficial.md). A escolha provisória do Baileys foi trocada.

| Opção | Situação | Papel |
|---|---|---|
| whatsmeow (Go, MPL-2.0) | Manutenção ativa; corrigiu a quebra de pareamento em cerca de 1 dia | Motor escolhido |
| WAHA com motor GOWS (Apache-2.0) | Servidor pronto com REST e webhooks sobre o whatsmeow; versão Core gratuita | **Piloto** |
| Gateway próprio em Go ou wuzapi (MIT) | Sessões com posse registrada no Postgres | **Acima de cerca de 1.000 números** |
| Baileys (MIT) | Manutenção fraca: sem versão estável da série 7, defeito de queda de conexão a cada 50 minutos aberto desde outubro, a mesma quebra de pareamento levou 7 semanas | Plano B, com versão fixada |
| Evolution API | Usa Baileys por baixo; a versão em Go exige licença | Fora |
| Bibliotecas baseadas em navegador (whatsapp-web.js, WPPConnect, open-wa) | Caras em memória; venom abandonado | Fora |
| Serviços hospedados (Z-API, W-API, Mega API e outros) | De R$ 20 a R$ 100 por número por mês; com 1.000 números, de R$ 30 mil a R$ 100 mil por mês | Só contingência |

- O adaptador fala HTTP com o gateway e recebe webhooks dele. Trocar WAHA por gateway próprio não mexe no domínio.
- O gateway roda na rede privada, sem porta pública, com imagem fixada por digest. Motivo: já houve pacote malicioso imitando o Baileys (`lotusbail`, mais de 56 mil downloads). Dependência desse tipo só entra com origem conferida.
- Não há medição confiável de memória por sessão em nenhuma opção: medir no piloto antes de dimensionar.
- A pesquisa não achou diferença de taxa de banimento entre bibliotecas. O que pesa é o comportamento: os códigos de erro documentados limitam contato com números novos. Isso confirma RF-28.
- Há relato de aviso de "conta em risco" até para cliente que só responde. O termo de ciência (RF-27) diz isso com todas as letras.
- Primeiro dia de E-09b (26/11/2026), pela documentação do WAHA e com o contêiner rodando: o eco do dono chega no evento `message.any` com `fromMe: true` e `source: app` (o que nós enviamos pela API vem com `source: api` e é ignorado); o contato vem em `from` (mensagem do paciente) ou `to` (eco), como `NUMERO@c.us` ou como identificador interno `NUMERO@lid`. Com `@lid`, o GOWS traz o telefone em `_data.Info.SenderAlt`/`RecipientAlt` (nv: confirmar no primeiro pareamento real); sem ele, o contato fica só com o LID, guardado como `lid:NUMERO` no lugar do BSUID (RF-23b) e usado para responder (`NUMERO@lid`). Os testes usam payloads da documentação; falta confirmar com um número real lido no QR.

### Conexão por QR code: como está implementada (E-09b)

- **Contêiner.** `devlikeapro/waha`, motor GOWS, Core (gratuito, Apache-2.0; o antigo Plus foi incorporado ao Core em 2026.6 e o tier "Community" de US$ 5/mês é só apoio). Imagem por arquitetura: produção usa `gows-arm-2026.10.1` (linux/arm64), desenvolvimento `gows-2026.10.1` (amd64), as duas fixadas por digest. Rede privada sem porta publicada, `mem_limit` 384 MB, sessões no volume `wahasessions`, painel e Swagger do WAHA desligados, log em `warn` (sem conteúdo). Webhook global por ambiente (`WHATSAPP_HOOK_*`): eventos `message.any`, `message.ack` e `session.status` para `http://api:3000/webhooks/waha`, com novas tentativas exponenciais.
- **Autenticação entre os dois.** Nós → WAHA: cabeçalho `X-Api-Key` com `WAHA_API_KEY`. WAHA → nós: HMAC-SHA512 do corpo em `X-Webhook-Hmac` com `WAHA_WEBHOOK_SECRET`; sem assinatura válida, 401 e nada gravado. Depois disso é o mesmo caminho da Cloud API: corpo cru em `inbound_events` (`provider = waha`), 200, job `inbound.process`.
- **Roteamento.** A sessão do WAHA se chama `qr-` + id do canal sem hífens e é a `account_id` em `channel_routes` (nunca reescrita).
- **Adaptador.** `createWahaAdapter` (`packages/channels`) implementa `ChannelAdapter` e passa a mesma suíte de contrato da Cloud API (`channel-contract.ts`). Envio de texto por `sendText`; os modelos de confirmação e lembrete vão como texto comum (não existe modelo aprovado nessa conexão); "visto" e "digitando" por `sendSeen`/`startTyping`; mídia baixada só da própria URL do WAHA (que guarda o arquivo por 1 hora). Estados: `WORKING` conecta; `FAILED`, `STOPPED` e pedido de QR code desconectam; enquanto o canal ainda está pendente (pareando), pedido de QR não é queda.
- **Limites de envio (RF-28).** Antes de cada envio do canal por QR: texto livre só para quem já escreveu (confirmação e lembrete podem ir para quem nunca escreveu); no máximo 6 por minuto e 150 em 24 horas por número, recusando acima disso; intervalo mínimo de 3 segundos entre envios, esperando em vez de recusar (H-47).
- **Painel.** Mais > Conexões mostra a conexão oficial primeiro e, abaixo, "Conexão por QR code (alternativa)". O botão abre os riscos do termo (versão 1.0, com link para o texto completo no site) e a caixa "Li e aceito os riscos"; o aceite vai em `audit_log` (`entity = whatsapp_qr_terms`, `action = accept`, usuário, data e versão) na mesma transação que cria o canal. Depois o QR code aparece e é atualizado a cada 3 segundos até conectar. Sessão caída: faixa de alerta e "Gerar novo QR code".
- **Queda de sessão (RF-29).** Pelo webhook `session.status` e por uma checagem a cada 5 minutos (`channel.session_health`), que também pega sessão que o WAHA não conhece mais. Canal conectado que cai: alerta ao operador (`channel_disconnected`) e push urgente ao dono, uma vez. WAHA fora do ar: um alerta ao operador por rodada, sem marcar queda.
- **Falha em massa (RF-29b).** Se numa rodada da checagem caírem 3 ou mais canais e metade ou mais dos checados, o worker dispara o alerta `channel_mass_failure` ao operador, que publica o aviso na página de status (`apps/site/src/data/status.json`, estado `degraded` e um incidente). A página é estática: o aviso é um PR do operador, não automático (decisão conservadora, registrada como hipótese).
- **Pendente.** Sessão cifrada em repouso (RF-29): o WAHA Core guarda a sessão em arquivos no volume `wahasessions` e o armazenamento em Postgres é recurso do WAHA Plus (pago), então a cifragem fica no disco: volume em partição LUKS no servidor (ver `docs/ops/producao.md`, seção 9), a confirmar no servidor antes do segundo cliente usar o QR. Lease de um único processo dono: com um contêiner só, não se aplica ainda. Migração QR → oficial (RF-29c) sem tela ainda.

## Abstração de canal

`packages/channels` expõe uma interface única. O domínio nunca importa tipos da Meta.

```ts
interface ChannelAdapter {
  verifyWebhook(rawBody: Buffer, headers: Headers): boolean
  parseWebhook(rawBody: Buffer): InboundEvent[]
  sendText(to: ContactRef, text: string, opts?: { replyTo?: string }): Promise<SendResult>
  sendTemplate(to: ContactRef, template: TemplateRef, vars: Record<string, string>): Promise<SendResult>
  sendAudio(to: ContactRef, mediaKey: string): Promise<SendResult>
  markReadAndTyping(providerMessageId: string): Promise<void>
  downloadMedia(mediaId: string): Promise<{ bytes: Buffer; mime: string }>
}

type InboundEvent =
  | { kind: 'message'; providerMessageId: string; contact: ContactRef; at: Date; content: MessageContent }
  | { kind: 'owner_echo'; providerMessageId: string; contact: ContactRef; at: Date; content: MessageContent }
  | { kind: 'status'; providerMessageId: string; status: 'sent' | 'delivered' | 'read' | 'failed'; error?: ProviderError; at: Date }
  | { kind: 'channel_state'; state: 'connected' | 'disconnected' | 'restricted'; at: Date }

type MessageContent =
  | { type: 'text'; text: string }
  | { type: 'audio' | 'image' | 'document' | 'sticker'; mediaId: string; mime: string; caption?: string }
  | { type: 'location'; lat: number; lng: number }
  | { type: 'interactive_reply'; id: string; title: string }
  | { type: 'unsupported'; raw: string }
```

## Entrada de webhook

| ID | Requisito |
|---|---|
| RF-20 | Validar assinatura; inválida responde 401 e registra |
| RF-21 | Gravar o payload bruto em `inbound_events` e responder 200 em menos de 2 segundos. Nenhum processamento de IA na requisição |
| RF-22 | Idempotência: `messages.provider_message_id` é único por canal. Evento repetido é descartado sem efeito |
| RF-23 | Ordenar mensagens da conversa pelo timestamp do provedor, não pela chegada |
| RF-23b | Resolução do contato: procurar primeiro por BSUID; sem BSUID, por telefone normalizado em E.164, tratando celular brasileiro com e sem o nono dígito como o mesmo número. Quando um evento traz BSUID e telefone de um contato que só tinha um dos dois, completa o registro em vez de criar outro. Índice único por `(tenant_id, bsuid)` e por `(tenant_id, telefone normalizado)` |
| RF-24 | Mídia: job imediato baixa e grava no R2. Falha tenta 3 vezes; persistindo, a mensagem fica marcada como "mídia indisponível" e o assistente pede ao paciente para reenviar ou escrever |
| RF-25 | Evento de status atualiza a mensagem. `failed` com erro de janela expirada ou de pagamento gera alerta ao operador |
| RF-26 | Reconciliação diária: mensagens enviadas sem status após 1 hora são listadas para o operador |

Implementação (E-09, 24/11/2026):

- **Roteamento.** O webhook chega sem tenant, só com o `phone_number_id` (ou o id da WABA, em `account_update`). A tabela de plataforma `channel_routes` (sem RLS, só leitura e inclusão pelo app) liga cada conta da Meta a um único canal. Conta sem rota: responde 200 e registra aviso, sem gravar nada.
- **Corpo bruto por tenant.** Uma entrega pode trazer números de tenants diferentes. Cada tenant grava em `inbound_events` só o trecho do próprio número, nunca o corpo inteiro. A reentrega tem o mesmo hash e não é enfileirada de novo.
- **Uso da Meta (24/11/2026).** O status da Cloud API traz o objeto `pricing` (`billable`, `category`, `type`). O job grava uma linha por mensagem entregue em `meta_message_usage` (tenant, canal, mês, categoria `service`/`utility`/`marketing`/`authentication`/`other`, cobrável, tipo), idempotente por `(tenant, canal, id da mensagem)`: os status repetidos (sent, delivered, read) não duplicam. Só metadados, sem texto. Preços em `packages/core/src/meta/pricing.ts`, em milésimos de centavo (centavos x 1000, inteiro, sem float): R$ 0,035 = 3.500; R$ 0,3217 = 32.170. Estimativa = respostas de atendimento acima de 1.000 por número no mês + utility cobrável + marketing cobrável, arredondada a centavos só na exibição. É estimativa do que a Meta cobra no cartão do próprio cliente (decisão do dono, 25/11/2026); não entra na nossa fatura.
- **Processamento.** Job `inbound.process` (pg-boss) dentro de `withTenant`: resolve o contato (RF-23b), grava a mensagem com `skipDuplicates` na chave única (RF-22), ordena pelo horário do provedor (RF-23) e só deixa o status avançar (lida não volta a entregue).
- **Eco do dono.** Gravado como mensagem do profissional (`human`, de saída). A troca do controle para `human` na mesma transação é da E-12.
- **Envio a BSUID (nv).** Quando o paciente esconde o telefone, o cliente envia para o BSUID. Confirmar com o número de teste da Meta.
- **Alertas (RF-25 e RF-26).** Falha com erro 131047 (janela expirada) ou 131042 (pagamento) gera log de erro para o operador; reconciliação diária às 7h de São Paulo lista mensagens de saída sem status há mais de 1 hora, por tenant, sem conteúdo.

Implementação (E-10, 25/11/2026):

- **Job `media.fetch`.** O processamento do webhook grava a mensagem de áudio, imagem ou documento com `media = { mediaId, mime, state: 'pending', attempts: 0 }` e, depois do commit, enfileira o job. Ele resolve a URL na Graph API, baixa, grava no R2 em `tenants/<tenant_id>/media/<id da mensagem>.<ext>` (RN-05) e passa o estado para `stored` com a chave. Figurinha não é baixada (sem `state`). Mídia do eco do dono também é guardada (para o painel), mas só o áudio do paciente é transcrito (e só se a conversa está com o assistente: com `control = 'human'` o áudio e a imagem do paciente ficam guardados e tocáveis, sem modelo, com `media.skipped = true`; ver H-215).
- **Tentativas (RF-24).** Cada falha soma em `attempts`; o job falha de verdade (o pg-boss tenta de novo com espera crescente) até a terceira, quando o estado vira `unavailable` e o job termina sem erro. Os logs levam só ids e o nome do erro.
- **Armazenamento.** Pedido assinado (SigV4, URL pré-assinada, sem SDK: `packages/core/src/media/sigv4.ts`, conferido contra o exemplo publicado pela AWS) para o R2, que é compatível com S3. Variáveis `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_MEDIA_BUCKET` e `R2_ENDPOINT` (opcional). Sem elas a mídia não é baixada e o painel mostra "indisponível".
- **O turno espera a mídia.** O turno que encontra mídia ainda em `pending` não roda; quando o job termina (guardada ou indisponível), ele pede um novo turno. Se o job se perder, o turno espera no máximo 2 minutos e segue tratando a mídia como indisponível. Se o turno já respondeu nesse meio-tempo, o fim tardio do job não gera segunda resposta.
- **Áudio.** A transcrição vai para `messages.text` (o áudio não tem legenda) e entra no histórico do modelo como `[áudio transcrito] ...`. Um áudio sem texto (indisponível ou silêncio) recebe a mensagem fixa de reenvio. A lista de urgência vale sobre a transcrição.
- **Corte em 3 minutos.** Os áudios do WhatsApp são Ogg/Opus: o corte é feito na última página Ogg antes de 180 s (a posição de cada página vem no cabeçalho), sem decodificar. Outro contêiner segue inteiro e a transcrição é cortada na proporção. Nos dois casos `media.truncated = true` e a resposta ganha, no código, o aviso fixo de que só os 3 primeiros minutos foram ouvidos.
- **Imagem e documento (RN-22, H-309).** Nunca vão ao modelo da conversa: um leitor à parte diz só o tipo do arquivo. Sozinhos (sem legenda): comprovante, exame e documento recebem resposta fixa pelo tipo; saudação ou encaminhada não recebe resposta; pedido de ajuda, rifa ou convite também não, mas o profissional é avisado (H-311); nos outros o Jev decide se é preciso responder, e o profissional é avisado de qualquer jeito. Arquivo não lido recebe "recebi e deixei aqui para o profissional ver" (H-305). Outros arquivos na mesma hora não recebem a mesma resposta de novo. Com legenda, a legenda é texto do paciente, precedida do tipo do arquivo, e o turno segue normal. Localização e figurinha sozinhas não geram resposta.
- **Painel.** A conversa traz `media: { state, mime, url }`; a `url` é a rota `GET /api/conversations/:id/messages/:messageId/media`, que confere o tenant e responde 302 para uma URL assinada do R2 de 5 minutos. O painel mostra player e transcrição do áudio, pré-visualização da imagem e link do documento.

Tratamento por tipo de conteúdo:

| Tipo | Conduta |
|---|---|
| Texto | Entra no turno |
| Áudio | Transcreve; a transcrição entra no turno marcada como áudio. Acima de 3 minutos: transcreve os 3 primeiros e avisa |
| Imagem, documento, vídeo | Não interpreta. Responde que recebeu e que o profissional verá; notifica o profissional. Evita processar exame ou laudo. Vídeo entra como documento |
| Figurinha | Ignora se vier junto de texto; sozinha, não gera turno |
| Localização | Registra; não gera resposta própria. No WAHA (GOWS) as coordenadas vêm de `_data.Message.locationMessage` |
| Mensagem corrigida (H-271; Cloud API) | Entra como mensagem de texto marcada como correção; o assistente responde ao texto novo |
| Mensagem apagada (H-271; Cloud API) | Sai do que o assistente lê; o profissional continua vendo a mensagem no painel, marcada "Apagada no WhatsApp", até a retenção de 90 dias (H-34). Se era só isso que esperava resposta, ninguém responde; uma resposta que já estava sendo escrita é descartada e refeita sem ela. Se a mensagem já tinha entrado no resumo da conversa, o resumo é refeito sem ela |
| Resposta a uma mensagem ("responder") (H-271; Cloud API) | O assistente lê, junto do texto, até 300 caracteres da mensagem citada e de quem ela é |
| Reação, mensagem apagada ou editada no WAHA, voto em enquete, aviso do sistema (troca de número), abertura da conversa (`request_welcome`) | Descartada no adaptador: não é registrada nem gera turno (21/12/2026: um 👍 recebia "Não consegui abrir essa mensagem") |
| Cloud API: `unsupported` com erro 131060 ("message unavailable") ou com `raw_type` `buttons`/`interactive` | Descartada. O 131060 é aviso provisório: em produção, nos 6 casos até 21/12/2026, o texto real chegou de 0 a 43 s depois. Botões só vêm de robô de outra empresa; responder abria um ciclo robô a robô (21/12/2026) |
| Não suportado (cartão de contato, enquete criada pelo paciente, pedido de compra, tipo que a Meta marca como `unsupported`) | Pede que o paciente escreva |

## Entrega natural (`NaturalResponseDelivery`)

Objetivo: responder ao conjunto do que o paciente escreveu, uma vez, em tempo plausível, sem fingir presença humana.

### Agrupamento de entrada

- Ao chegar uma mensagem com a conversa em controle da IA, agenda-se (ou reagenda-se) o job `turn:{conversationId}` para **6 segundos** depois.
- Cada mensagem nova dentro da janela reagenda o job, até o limite de **20 segundos** desde a primeira mensagem do grupo.
- Se o paciente envia mensagem enquanto o turno está sendo gerado, o turno em curso é invalidado (ver "trava de envio") e um novo começa com todas as mensagens.
- Parâmetros configuráveis por tenant, com esses padrões.

### Execução do turno

1. Marca a última mensagem como lida e liga o indicador de digitação.
2. Executa o agente (modelo e ferramentas).
3. Calcula o atraso alvo: `alvo = limitar(1,5 s + caracteres / 40 por segundo, 1,5 s, 8 s)`.
4. Espera `max(0, alvo − tempo já gasto no processamento)`. Se o processamento já passou do alvo, envia de imediato.
5. Passa pela trava de envio e envia.

Regras:

- **Uma mensagem por turno é o padrão.** Dividir em duas só quando há um bloco reutilizável separado (endereço com instruções, ou dados de pagamento), e nunca mais de duas.
- Sem atraso artificial acima de 8 segundos.
- Se o processamento passar de 20 segundos, o indicador é reenviado uma vez. Passando de 45 segundos, o turno é abortado, o paciente recebe uma mensagem fixa ("Só um instante, já te respondo") e o profissional é notificado. As mensagens continuam pendentes: uma varredura por minuto pede novo turno para toda conversa que espera o assistente há mais de 100 segundos (turno abortado, falho ou perdido) e, depois de três falhas, avisa o paciente e passa ao profissional (H-245). Cada modelo da conversa tem 20 segundos para responder, para o segundo ter tempo antes dos 45.
- O indicador não é usado em mensagens ativas (lembretes).
- Nada disso muda a identificação do assistente como virtual.

## Controle da conversa

### Estados

| Estado | Quem responde | Entrada no estado |
|---|---|---|
| `ai` | Assistente | Padrão; ou retomada explícita; ou expiração da pausa |
| `human` | Profissional | Eco de mensagem do dono; botão "assumir" no painel; pedido de transferência feito pelo assistente; regra de urgência |

Campos: `control`, `control_reason` (owner_echo, dashboard, agent_handoff, safety, system), `control_changed_at`, `pause_expires_at` (nulo por padrão).

### Regras

| ID | Requisito |
|---|---|
| RF-30 | Evento `owner_echo` muda a conversa para `human` na mesma transação em que a mensagem é gravada, exceto o eco automático (saudação ou ausência do app Business: até 15 s da mensagem do paciente e texto já visto como eco em outra conversa do consultório em 30 dias; H-218) |
| RF-31 | Em `human`: nenhum turno é gerado; jobs de follow-up e recuperação da conversa são suspensos. Lembrete de consulta já agendada continua, porque é transacional e independe da conversa |
| RF-32 | Retomada: botão "devolver ao assistente" no painel. Expiração automática por tenant, **ligada por padrão em 3 h** (H-211, 21/12/2026), conta a partir da última mensagem do profissional ou da transferência comum; urgência não expira; acabada a pausa, o assistente responde sozinho a pergunta ou o pedido que o cliente deixou nela, das 8h às 21h e até 1 hora depois (H-304, H-307, H-308); quem o profissional chamou primeiro e não é cliente fica com ele (H-308); o profissional muda ou desliga em "Como ele atende" |
| RF-33 | Ao voltar para `ai`, o assistente não responde ao histórico. Só reage à próxima mensagem do paciente |
| RF-34 | Toda mudança de controle gera `audit_log` e evento no inbox |
| RF-35 | Transferência pedida pelo assistente envia ao paciente uma mensagem dizendo que o profissional responderá, e notifica o profissional (push no painel e, se configurado, mensagem em número pessoal) |
| RF-36 | Se a transferência não é atendida em tempo configurável (padrão 2 horas em horário comercial), o profissional recebe novo aviso; um primeiro aviso sai já em 15 minutos (H-251). O assistente não reassume sozinho |

**Botões do lembrete com a conversa no profissional (H-251):** "Confirmar" confirma o agendamento do último lembrete, sem mensagem de volta; "Remarcar" avisa o profissional. Nos dois casos o assistente não responde, porque a conversa não é dele.

**Robô que varia o texto (H-251):** se a outra parte só manda mensagens longas (40 caracteres ou mais) e responde duas vezes em menos de 10 segundos depois do assistente, ele para sem avisar, como no robô que repete o texto (H-220).

**Parece contato pessoal (H-270):** o número do profissional costuma ser também o pessoal. No modo automático, ao lado da resposta, o Jev lê as últimas 12 mensagens com texto e diz se é assunto particular, de outra empresa ou de um lugar em que o profissional é o cliente. Se for, o profissional recebe um aviso e a conversa mostra a sugestão com o botão "Contato pessoal" (H-221). Quem decide é ele: até tocar, o assistente continua respondendo. A sugestão aparece uma vez por conversa, nunca para quem tem ou já teve consulta no sistema, e não atrasa a resposta. Quando a pessoa pede algo particular (favor, dinheiro, convite), a conversa passa ao profissional (H-311).

**Cliente irritado ou que pede uma pessoa (H-299):** no modo automático, ao lado da resposta, o Jev lê a mensagem. Irritação ou insatisfação com o consultório: o assistente responde como sempre, o profissional recebe o aviso "Um cliente parece insatisfeito" (no máximo um por conversa a cada 24 horas) e a conversa mostra a marca "O cliente pareceu insatisfeito". Pedido de falar com alguém de verdade: a resposta sai com a frase de passagem no fim e a conversa vai para o profissional, como em qualquer transferência.

### Trava de envio

Impede resposta atrasada depois que o humano assumiu ou que o paciente escreveu de novo.

- Cada conversa tem `turn_version`, incrementado a cada mensagem do paciente, a cada eco do dono e a cada mudança de controle.
- O turno lê a versão ao começar. O envio ocorre dentro de uma transação que faz `select ... for update` na conversa e confere: `control = 'ai'` **e** `turn_version` igual ao lido. Diferente, a resposta é descartada e registrada como `discarded`.
- A mesma verificação vale para mensagens agendadas ligadas à conversa. Exceção (E-22, RF-31): confirmação e lembretes de agendamento seguem mesmo com a conversa em controle humano; eles tomam o `for update` da conversa e passam por `proactiveGate`, mas não conferem `control` nem `turn_version`.
- Efeitos de ferramentas já executados (um agendamento criado) não são desfeitos pelo descarte. O turno seguinte recebe no contexto o que foi feito.
- Trava também para efeitos (03/12/2026): toda ferramenta que grava estado de negócio (`agendar`, `remarcar`, `cancelar`, `confirmar_presenca`, lista de espera, nome, e-mail, pergunta sem resposta) faz o mesmo `select ... for update` na conversa como último passo da transação da escrita, depois de qualquer leitura de rede (horários ocupados do Google) e antes do commit, e confere `control = 'ai'` e `turn_version` (`turnStillCurrent` em `@app/db`; `writeInTurn` e o campo `turn` dos pedidos de agenda). Mudou: nada é gravado e a ferramenta devolve `erro: conversa_mudou` com a instrução de não repetir a ação e responder à nova mensagem. Ponto de linearização: o bloqueio da linha da conversa. A mensagem nova (`scheduleTurn`) e a troca de controle (`setControl`) sobem a versão com `UPDATE` na mesma linha, então se ordenam com a escrita: confirmada antes do bloqueio, a escrita é recusada; chegada depois, espera o commit e conta como "depois da operação" (o turno seguinte vê o efeito). Não há janela entre conferir e gravar, e o bloqueio nunca fica preso durante uma chamada de rede. A chave de idempotência das ações de agenda é conversa + contato + `turn_version` + ação + horário (não o id do turno): a nova tentativa da validação, o fallback de modelo e o job repetido com outro turno na mesma versão repetem a chave, e um `pg_advisory_xact_lock` pela chave faz o segundo esperar o primeiro e devolver o mesmo agendamento. Ferramentas só de leitura (`consultar_horarios`, `listar_agendamentos_do_paciente`, saldo de pacote) não conferem.

Implementação (E-11 e E-12, 24/11/2026):

- `conversations.pending_since` guarda a primeira mensagem do paciente ainda sem resposta. Cada mensagem agenda o job `conversation.turn` para `min(6 s, pending_since + 20 s − agora)`, com chave `(conversa, versão)`. Um job de versão antiga encontra outra versão e não roda.
- O turno reivindica todas as mensagens do paciente desde `pending_since`, gera a resposta fora de transação e só envia sob `select ... for update`. Descartado, `pending_since` continua, e o turno seguinte responde a tudo.
- O agendamento do turno acontece depois do commit da transação que gravou a mensagem, para o job nunca ver a versão antiga.
- `setControl` (em `@app/db`) é o único caminho de troca de controle: sobe a versão, zera `pending_since`, cancela follow-ups ao ir para `human` e grava `audit_log`. A API (`POST /api/conversations/:id/control`) e o worker (eco, transferência, expiração) usam a mesma função.

### Desconectar pelo painel (02/12/2026)

`DELETE /api/whatsapp` (oficial) e `DELETE /api/whatsapp/qr` (QR code), só o dono (`whatsapp:manage`). O canal não é apagado: vai para `status = removed`, com conversas e mensagens intactas, e sai das telas (volta a escolha das duas formas). Na mesma ação: a rota de entrada (`channel_routes`) é removida, então o webhook desse número cai em "conta desconhecida" e nada novo entra; o remetente (`createChannelSender`, usado pelo worker e pelo painel) recusa canal `removed`, então nenhuma mensagem sai nem com o token da plataforma; o token da Meta guardado é apagado (o PIN fica, pois o mesmo número exige o mesmo PIN ao reconectar); a ação vai para a auditoria (`whatsapp_channel`, antes e depois). No QR code o WAHA faz `logout` da sessão antes de qualquer mudança (sessão que o WAHA não conhece, 404, vale como já desconectada; outra falha devolve 502 e não muda nada). Na Meta não desregistramos o número. Reconectar o mesmo número reaproveita o mesmo canal e recria a rota. A situação do passo "WhatsApp" da configuração, o estado do atendimento e a visão do operador só contam canais `connected`, então refletem a desconexão. O monitor de sessões e os eventos de estado ignoram canal `removed`.

### Eventos perdidos

- Estado `disconnected` do canal ou ausência de qualquer webhook por período anormal em horário comercial gera alerta ao operador e aviso ao profissional para abrir o app.
- Com o canal desconectado, o painel mostra aviso de que respostas pelo celular podem não pausar o assistente. `ponytail:` não há como detectar eco perdido; a mitigação é o alerta e o botão no painel.

## Jornada do paciente (JOR-02, H-126)

Cada conversa tem uma etapa da jornada, guardada em `conversations.journey_stage` e mudada só por evento de sistema; nada vem de intenção inferida por modelo. Cada evento é uma linha de `journey_events` (ids e enums, nunca texto), gravada na mesma transação que muda a etapa. O redutor é puro: `nextStage(etapa, evento)` em `packages/core/src/journey/`.

| Evento | Quem emite | Etapa |
|---|---|---|
| `patient_message` | entrada (mensagem nova do paciente) | `new_contact` se ainda não há etapa |
| `price_asked` | entrada, quando a mensagem pergunta preço (sinal por palavra, como H-122; só o tipo do evento fica) | `interest` |
| `slots_offered` | `consultar_horarios` e a oferta da lista de espera, ao gravar os horários oferecidos | `slots_offered` |
| `booking_started` | `agendar` recusado pela agenda (horário tomado, recusa, `acao_nao_gravada`) ou proposto no modo aprovar, sob a trava de turno | `booking_started` |
| `booked` | qualquer agendamento gravado (assistente, painel, link), na transação do agendamento | `booked` |
| `confirmed` | `confirmar_presenca` | `confirmed` |
| `attended`, `no_show` | "Compareceu" ou "Faltou" no painel | `attended`; faltou volta a `service_clarified` |
| `cancelled` | qualquer cancelamento (assistente, painel, link) | volta a `service_clarified` |
| `follow_up_due` | alerta de retorno (H-104) | `follow_up`, só depois de `attended` |

Ordem: `new_contact`, `interest`, `service_clarified`, `slots_offered`, `booking_started`, `booked`, `confirmed`, `attended`, `follow_up`. Evento fora de ordem não faz a etapa voltar; só cancelar e faltar voltam. Depois de `attended` ou `follow_up`, só um novo agendamento abre outro ciclo. A etapa **não entra no prompt** até ser medida no laboratório; o painel a mostra no cabeçalho da conversa (spec 10). Um contato com mais de uma conversa: a etapa segue a conversa mais recente.

## Templates e mensagens ativas

| Uso | Categoria esperada (nv) | Momento |
|---|---|---|
| Confirmação de agendamento | Utility | Imediato; se dentro da janela, vai como texto comum |
| Lembrete de consulta | Utility | 24 horas antes, configurável |
| Pedido de avaliação | Utility ou marketing | Módulo Pro |
| Reativação | Marketing | Módulo Pro, com opt-in registrado |
**Mensagens que ninguém pediu (H-250):** pesquisa, avaliação, falta, retomada de lead e alerta de retorno só saem das 8h às 21h no fuso do consultório; o que vence à noite espera a manhã. Visita marcada semanas depois não gera mensagem. Uma falha com um cliente não segura os próximos: recusa definitiva do WhatsApp encerra o item, o resto tenta de novo na varredura seguinte. Lembrete, vaga da lista de espera e o agradecimento a quem respondeu a pesquisa não esperam.

| Alerta de retorno (H-104) | Utility | Essencial, N dias depois do último atendimento do serviço, ou da última sessão do pacote com prazo próprio (H-135), sem opt-out (lembrete de serviço, decisão do dono, 07/12/2026); dentro da janela, texto comum |
| Pesquisa de satisfação (H-134) | Marketing (rascunho) | Pro, 3 h depois de "Compareceu"; só dentro da janela de 24 h. `pesquisa_satisfacao` é rascunho: não é cadastrado nem enviado à Meta; fora da janela a pergunta não sai |
| Lembrete reforçado (H-105) | Utility | 48 h antes, só para agendamento em risco de falta |
| Lembretes com botões (H-106) | Utility | Mesmos momentos do lembrete, com o botão de resposta rápida Confirmar (sem Remarcar desde a H-293) |

- Templates são cadastrados por nós em cada WABA no onboarding, com texto padrão por especialidade.
- Opt-out: palavras como "parar" ou "sair" marcam `contacts.opt_out` e bloqueiam mensagens ativas. Regra determinística, antes do modelo. Cada mudança de consentimento (opt-in na primeira mensagem, opt-out por palavra ou pelo painel) também grava uma linha em `consent_events` (tipo, categoria, origem, quem, quando); ver H-32.
- Mensagem ativa dentro da janela de 24 horas vai como texto livre, sem template. Os textos de confirmação, lembretes, "Lembrar de voltar" e pesquisa de satisfação são editáveis por consultório (H-212, `tenants.auto_messages`); fora da janela sai o modelo aprovado, que o profissional também edita: cada edição cria um modelo novo com nome versionado, enviado à Meta, e a versão anterior segue enviando até a nova ser aprovada (H-214, `message_template_versions`; estado pelo webhook `message_template_status_update` e por varredura de 15 min). Lembretes no canal oficial vão com o botão Confirmar; no QR, o texto pede CONFIRMAR, a não ser que o texto do profissional já diga como confirmar (H-293).
- Confirmação e lembretes aceitam um texto próprio para quem já é cliente (H-281, chaves `...Returning` em `tenants.auto_messages`), escolhido no envio por visita anterior ou pela marca da ficha (`contacts.returning_client`). Sem ele, sai o texto comum. Fora da janela, se esse texto não usa `{local}`, o modelo leva só o endereço, sem "como chegar".
- **Template de reativação** (H-57, categoria MARKETING, idioma `pt_BR`; nome e texto em `ReactivationTemplate`, `packages/core/src/growth/reactivation.ts`): `reativacao_cliente`, corpo "Olá, {{1}}! Aqui é do {{2}}. Faz um tempo que não nos vemos. Se quiser voltar a agendar, é só responder esta mensagem. Para não receber mais avisos como este, responda PARAR." `{{1}}` é o primeiro nome (ou "tudo bem" sem nome) e `{{2}}` o nome do consultório. **Precisa ser cadastrado e aprovado na Meta em cada WABA antes do primeiro envio**; sem aprovação o envio falha e o painel diz que nada foi cobrado. Sempre vai como template, mesmo dentro da janela de 24 horas (é marketing e tem o seu preço). Só no canal oficial: na conexão por QR code o envio é bloqueado.
- **Templates novos** (H-104 a H-106; nomes e textos em `packages/core/src/reminders/templates.ts` e `growth/return-alert.ts`; a cadastrar e aprovar na Meta, como os demais): `alerta_retorno` (UTILITY; `{{1}}` primeiro nome, `{{2}}` serviço, `{{3}}` consultório; exemplo próprio para a revisão da Meta; não exige opt-in de marketing, só ausência de opt-out), `lembrete_agendamento_botoes`, `lembrete_confirmacao_reforcado` e `lembrete_confirmacao_reforcado_botoes` (UTILITY, mesmas quatro variáveis do lembrete; os de botões têm o botão de resposta rápida "Confirmar" e a linha "Se preferir, toque no botão." depois da mesma frase, H-293; os enviados antes ainda têm "Remarcar", cuja carga `remarcar` segue tratada). O Embedded Signup cria os três de lembrete e `alerta_retorno` em cada WABA (`SIGNUP_TEMPLATES`).
- **Rascunhos de retomada** (JOR-05, H-130; MARKETING, `pt_BR`; nomes e textos em `RecoveryTemplateDrafts`, `packages/core/src/recovery/texts.ts`): `retomada_preco`, `retomada_horarios`, `retomada_agendamento`, `retomada_cancelamento`, `retomada_falta` e `retomada_pacote`, com `{{1}}` primeiro nome e `{{2}}` consultório, sem horário nem valor. **Só rascunhos: não são cadastrados na Meta nem entram no Embedded Signup.** Até haver template aprovado, a retomada fora da janela de 24 horas não sai e o profissional é avisado.

### Pesquisa de satisfação (H-134, JOR-07)

- Recurso `satisfaction_survey` (Pro, nasce desligado). A varredura de um minuto pergunta, 3 h depois de "Compareceu" (atendimentos marcados nos 3 dias anteriores), "Como foi o seu atendimento hoje no {consultório}?". No canal oficial vai com três botões de resposta rápida (Ótimo, Bom, Poderia melhorar); na conexão por QR code, o texto traz os números (1 Ótimo, 2 Bom, 3 Poderia melhorar). Mesmo caminho das outras mensagens ativas: opt-out, IA no controle, janela de 24 h.
- Uma pergunta por atendimento (linha de `scheduled_messages`, tipo `satisfaction_survey`, no atendimento) e no máximo uma pergunta aberta por cliente (48 h para responder). Fora da janela a pergunta não sai (linha `cancelled`) e ninguém é avisado: não há o que fazer. O template MARKETING `pesquisa_satisfacao` (`packages/core/src/satisfaction/satisfaction.ts`) é só rascunho, fora de `SIGNUP_TEMPLATES`; se um dia for aprovado, sai fora da janela só com aceite de marketing registrado.
- A resposta é lida por código na entrada (título ou id do botão, ou o dígito), antes do modelo, e guardada só como nota em `satisfaction_responses` (1 a 3, uma por atendimento). Não há turno do modelo para ela. Mensagem que não é exatamente uma das opções (por exemplo "foi bom, mas ainda dói") é mensagem comum e segue o fluxo atual, inclusive a dúvida clínica (H-117). Nenhum texto livre é guardado fora da conversa.
- A varredura responde com texto fixo: "Poderia melhorar" recebe agradecimento e vira aviso privado ao profissional (push `unhappy_visit`, sem nome nem conteúdo, e item no Início até alguém tocar "Visto"); e também recebe o link de avaliação. Toda resposta ("Ótimo", "Bom" ou "Poderia melhorar") recebe o agradecimento e o link de avaliação pelas regras de H-48 (recurso `review_request` ligado, link no perfil, uma por atendimento e uma a cada 90 dias por cliente, no mesmo livro `review_request`); sem isso, só agradecimento. O link nunca depende da nota: o Google proíbe pedir avaliação só de quem está satisfeito (H-189). Com a pesquisa ligada, o pedido de avaliação comum não sai enquanto a pergunta espera resposta (48 h) nem para quem respondeu; depois disso sai para quem não respondeu, pelo mesmo atraso e limites de H-48 (só atendimentos dos 3 dias anteriores). Nenhum benefício ligado à resposta.
- Contagens por opção na semana em Resultados › Qualidade da semana. As notas são apagadas com o pedido de exclusão do cliente e no encerramento da conta.

## Onboarding do canal

1. Embedded Signup em modo coexistência; o profissional lê o QR code no app Business.
2. Sistema grava `phone_number_id`, WABA e assina os webhooks, incluindo `smb_message_echoes`.
3. Profissional cadastra forma de pagamento na Meta. O onboarding verifica e só então ativa o assistente.
4. Envio de mensagem de teste para um número do próprio profissional.
5. Histórico sincronizado pela coexistência não é usado para gerar respostas. Fica disponível só como contexto do inbox.

Enquanto não formos Tech Provider verificados, o piloto pode entrar pelo limite de 10 onboardings por semana, por um BSP ou pela conexão por QR code, com o termo de ciência (RF-27).

Implementação (E-24, 25/11/2026, documentação da Meta lida no mesmo dia):

- Painel: botão "Conectar WhatsApp" no passo 6 da configuração e em Mais > Conexões. Carrega o SDK do Facebook e abre o Embedded Signup v5 (`extras.version: 'v5'`, que já oferece a coexistência; a v4 com `featureType` deixou de mostrar a opção depois do fim da v2/v3 em 15/10/2026, visto em 03/12/2026). O código vem no retorno do login; WABA (`messaging_account_ids` na v5) e número, no evento `WA_EMBEDDED_SIGNUP` (`FINISH` ou `FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING`). Sem a WABA no evento, a API a encontra pelo token. Sem `META_APP_ID`, `META_ES_CONFIG_ID`, `META_APP_SECRET` e `META_TOKEN_KEY` o botão some e a tela diz que a conexão não está disponível.
- API: `POST /api/whatsapp/connect` (só o dono) troca o código pelo token de negócio, grava o token cifrado (`channels.access_token_enc`, AES-256-GCM como os do Google), cria ou atualiza o canal e a rota (`channel_routes`, que nunca é reescrita: número de outra conta volta 409). Depois roda, em ordem, os passos idempotentes gravados em `channels.setup_done`: assinar o app na WABA (`subscribed_apps`), registrar o número com PIN aleatório guardado cifrado (pulado em coexistência, que a Meta já registra), criar os dois modelos UTILITY (`agendamento_confirmado` e `lembrete_agendamento`, pulando os que já existem). Não conferimos a forma de pagamento: o campo `primary_funding_id` da WABA só responde a BSP (erro 10 para Tech Provider, verificado em 26/11/2026). Erro da Meta para no passo, guarda o código em `channels.setup_error` e o painel mostra a tradução (`provider-errors.ts`); `POST /api/whatsapp/retry` continua de onde parou. O canal só fica `connected` com todos os passos.
- Envio: o canal com token próprio envia com ele; sem, vale `META_ACCESS_TOKEN` (número nosso de teste ou do piloto).
- Os campos de webhook do app (`messages`, `smb_message_echoes`, `history`, `smb_app_state_sync`, `account_update`) são configurados no painel da Meta pelo dono.

### Histórico da coexistência (E-24b, 26/11/2026)

Fonte: Meta, "Onboarding WhatsApp Business app users" (lida em 26/11/2026). Depois do onboarding há **24 horas** para pedir a sincronização, e cada pedido vale **uma vez** (`POST /{phone_number_id}/smb_app_data` com `sync_type` `smb_app_state_sync` para contatos e `history` para mensagens). Se passar, só desconectando o número e refazendo o Embedded Signup. O dono também precisa liberar o compartilhamento no app Business do celular; se não liberar, chega um `history` com erro 2593109.

- **Autorização.** Em Mais > Conexões, número em coexistência com o canal pronto mostra o cartão "Trazer o histórico do seu WhatsApp?" com o que vem e o que não vem, o prazo e dois botões. Só "Autorizar e trazer" chama a Meta (`POST /api/whatsapp/history-import`, só o dono, auditado); "Agora não" encerra a oferta. Estado em `channels.history_import` (`none`, `offered`, `requested`, `declined`, `unavailable`, `done`), início da janela em `channels.onboarded_at`. O prazo vencido aparece como `expired` na leitura, sem rotina. Os dois pedidos ficam em `setup_done`: se o segundo falhar, o mesmo clique continua sem repetir o primeiro.
- **O que chega (área de espera).** Webhook `smb_app_state_sync`: nome e telefone dos contatos. Webhook `history`: só mensagens de texto dos últimos 90 dias (H-34); áudio, imagem e documento viram marcador, nada é baixado. Nada chega antes de `requested`; o progresso (`history_progress`) vem em cada pacote e 100% marca `done`. **Nada disso entra direto em Clientes nem em conversas**: fica nas tabelas de espera `import_contacts` (nome, telefone ou BSUID, número de mensagens, primeira e última data) e `import_messages` (o texto, só até o dono decidir), ambas com `tenant_id` e RLS. O que o dono não decidir em 7 dias é apagado por uma rotina diária do worker (`retention.import_staging`, 03:40 de São Paulo; H-49). Remover da agenda do celular não muda nada.
- **Revisar importação.** Com o histórico em `done`, o cartão em Mais > Conexões e o item da lista de Início levam a "Revisar importação" (`/mais/conexoes/revisar-importacao`, só o dono): lista de contatos com nome, telefone, número de mensagens e data da última; busca; "Selecionar todos" (só os que a busca mostra) e "Limpar seleção"; por contato, a caixa "adicionar como cliente" e, só então, a chave "Trazer as mensagens" (desligada por padrão: mensagem é opcional); "Ver mensagens" mostra as últimas 5 do contato, só para o dono. Nada vem marcado. "Importar N clientes" (`POST /api/whatsapp/history-import/review/confirm`, auditado) cria só os contatos escolhidos em Clientes, sem registro de consentimento (a pessoa não escreveu para nós), e, para quem teve a chave ligada, as mensagens em `messages` com `imported = true` e `created_at` igual ao horário original, como antes. O que não foi escolhido é apagado. "Descartar tudo" (`.../discard`, com pergunta de confirmação) apaga tudo que está na espera. As duas ações só valem com o histórico em `done` (senão 409), porque apagam o resto, e fecham a importação (`channels.history_reviewed_at`): depois disso os webhooks de histórico são ignorados.
- **O que não acontece com o importado.** Não abre turno, não conta conversa nem uso, não mexe em não lidas nem em quem tem a conversa, e o assistente nunca o lê (contexto, resumo e fila de pendentes filtram `imported = false`; o relatório semanal e a conferência de entrega também). Aparece na conversa como "Do histórico do WhatsApp".
- **Ecos.** `smb_message_echoes` já assumia a conversa (RF-30); agora a mensagem sai marcada `sent_from_phone` e o painel a mostra como "Você (celular)". O mesmo vale para as mensagens do dono no histórico.
- **Perguntas frequentes (opcional).** Depois de `done` e da revisão, o botão "Sugerir com IA" (`POST /api/whatsapp/history-import/suggestions`) manda ao modelo só as perguntas dos pacientes das mensagens que o dono escolheu importar (a espera nunca é lida) que o juízo de informação de saúde liberou, pede perguntas gerais sem dado pessoal, passa o resultado pelo mesmo juízo e grava como pendentes (`knowledge_items.source = history`, sem resposta, inativas) na lista de perguntas sem resposta do assistente. Nada é publicado sem o dono responder e aprovar. Falha ou lentidão do juízo descarta o texto. Sugestão de tom de voz a partir do histórico: não feita.
- **Falta (precisa de número real em coexistência):** conferir os payloads com um histórico verdadeiro (fixtures seguem a documentação), a mídia dos últimos 14 dias que a Meta manda depois em `messages` com o mesmo id (hoje o marcador fica), e conferir a rotina de retenção do texto (90 dias, H-34) com histórico real.

Implementação do inbox (E-16 e E-18b, 25/11/2026):

- `lockConversation`, `turnMayDeliver` e `recordOutbound` (em `@app/db`) são a trava de envio de todos os caminhos: turno do worker, mensagem do painel e decisão sobre rascunho. O rascunho só vale com `turn_version` igual ao da conversa e `control = 'ai'`, conferidos sob o lock; rascunho velho volta 409.
- Tempo real: gatilhos no banco fazem `pg_notify('inbox_changes', {t, c})` (só ids) em `conversations`, `messages` e `turns`; a API escuta numa conexão própria e entrega por SSE (`GET /api/events`) apenas ao tenant do usuário.
- Aviso ao profissional: Web Push (`push_subscriptions`, chaves VAPID no `.env`), sem conteúdo de mensagem nem nome; o aviso de rascunho só abre a conversa, nunca envia (H-71). Rascunho parado e transferência sem resposta agendam jobs de lembrete.
