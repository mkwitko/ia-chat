# Suboperadores — Consultório Aberto

**Versão 1.1 — vigente a partir de 26/12/2026** (entram Mistral, Asaas para a cobrança do paciente e ViaCEP; textos de TypeSafe e Google Agenda corrigidos)

Lista pública e versionada. Para cada fornecedor no exterior, o mecanismo de transferência (cláusulas-padrão da ANPD, Resolução CD/ANPD 19/2024) é acompanhado em `transferencia-internacional.md`, que traz o status de cada DPA. Mudanças são avisadas aos clientes conforme o [Contrato de Operador](contrato-de-operador.md), cláusula 7.


## Suboperadores que tratam dados de pacientes

| Suboperador | Finalidade | Dados | Local | Mecanismo de transferência |
| --- | --- | --- | --- | --- |
| Oracle Cloud (servidor) | Servidores da API, do processamento em segundo plano, do banco Postgres e do gateway da conexão por QR code | Todos os dados do serviço | Brasil (São Paulo, `sa-saopaulo-1`, conferido em 07/12/2026) | Não se aplica: sem transferência internacional |
| Cloudflare, Inc. (R2 e Tunnel) | Armazenamento de mídia (áudios, imagens, documentos) e backup contínuo do banco | Mídia e cópia de segurança de todos os dados | Exterior, conforme a região do bucket | Cláusulas-padrão ANPD, se fora do Brasil |
| Vercel, Inc. (AI Gateway) | Intermediário que encaminha as chamadas aos modelos de IA | Texto das conversas, transcrições, dados de agenda enviados ao modelo | Estados Unidos | Cláusulas-padrão ANPD |
| OpenAI (via Vercel AI Gateway) | Modelos de linguagem que geram as respostas e leem as fotos que o Cliente mandou ler | Texto das conversas, contexto de agenda, imagens | Estados Unidos | Cláusulas-padrão ANPD |
| Anthropic (via Vercel AI Gateway) | Modelos de linguagem de reserva e de escalada | Texto das conversas, contexto de agenda, imagens | Estados Unidos | Cláusulas-padrão ANPD |
| Mistral AI (via Vercel AI Gateway) | Transcrição dos áudios | Áudios enviados pelo paciente | União Europeia (sede; local do processamento não confirmado) | Contrato com o Vercel, com retenção zero |
| Asaas Gestão Financeira | Cobrança do atendimento ao paciente, quando o Cliente liga os pagamentos | Nome, CPF, telefone, valor e situação da cobrança | Brasil | Não se aplica: sem transferência internacional |
| TypeSafe (modelo Jev) | Verificações automáticas: urgência, confirmação, validação da resposta, presença de dado de saúde | Texto das mensagens a verificar, que pode conter a queixa | Estados Unidos (informado na documentação do provedor em 24/11/2026) | Cláusulas-padrão ANPD |
| Langfuse (Langfuse Cloud) | Registro técnico das chamadas de IA, para qualidade e custo | Só metadados técnicos (modelo, tokens, latência, custo, ids), sem texto de conversa | União Europeia | Cláusulas-padrão ANPD |
| Functional Software, Inc. (Sentry) | Relatórios de erro | Dados técnicos, **sem conteúdo de mensagem**, com telefone e e-mail removidos | Exterior, conforme a região da conta | Cláusulas-padrão ANPD, se fora do Brasil |
| Axiom, Inc. | Registros técnicos (logs) | Identificadores e códigos técnicos, **sem conteúdo de mensagem** | Exterior, conforme a região da conta | Cláusulas-padrão ANPD, se fora do Brasil |

## Serviços contratados pelo Cliente, nas contas dele

| Serviço | Finalidade | Dados | Local |
| --- | --- | --- | --- |
| Meta Platforms (WhatsApp Business Platform, Cloud API) | Envio e recebimento das mensagens | Telefone, nome do perfil, mensagens e mídia | Exterior (provedor global) |
| Google (Google Agenda) | Espelho da agenda, quando o Cliente conecta | Eventos de agendamento (horário, serviço e nome do paciente); horários ocupados e títulos dos eventos lidos. Os títulos dos eventos do Google nunca vão a modelo de IA; só os horários livres derivados vão ao assistente (via Vercel AI Gateway, ZDR, sem treino) | Exterior (provedor global) |

## Prestadores que tratam só dados dos nossos clientes (não de pacientes)

Nestes casos somos controladores (ver a [Política de Privacidade](politica-de-privacidade.md)).

| Prestador | Finalidade | Dados | Local |
| --- | --- | --- | --- |
| Asaas Gestão Financeira | Cobrança da assinatura e nota fiscal | Nome, CPF ou CNPJ, e-mail, faturas | Brasil |
| Google (login) | Entrar no painel com a conta Google | Nome, e-mail, identificador da conta | Exterior (provedor global) |
| Cloudflare (Turnstile) | Verificação anti-robô nos formulários do site | Dados técnicos do navegador | Exterior (provedor global) |
| Serviços de notificação do navegador (Google, Mozilla, Apple) | Entrega de notificações do painel | Endereço de inscrição; a notificação não traz conteúdo de mensagem | Exterior (provedor global) |
| ViaCEP | Preencher o endereço a partir do CEP no painel | CEP do consultório | Brasil |
| Meta (botão de conectar o WhatsApp) | Abrir a janela de conexão do WhatsApp no painel | Dados técnicos do navegador | Exterior (provedor global) |
| Resend, Inc. | E-mails de conta e cobrança | Nome, e-mail | Estados Unidos (operação principal, conforme o DPA do provedor) |

## O que não é suboperador

- **Groq** e outros modelos usados só em desenvolvimento e testes: nunca recebem dados reais (ambiente de teste não usa dados de pacientes).
- Modelos usados na bateria de avaliação recebem só conversas fictícias.
