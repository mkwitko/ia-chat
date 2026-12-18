# Análise do app na Meta (App Review): respostas para colar

**Status: aprovado em 18/12/2026** (`whatsapp_business_messaging`, `whatsapp_business_management`, `public_profile`). Verificação de Uso de Dados concluída. Falta só conferir o app em modo Live.

App 1166085052489644. Página: https://developers.facebook.com/apps/1166085052489644/app-review/requests/

As respostas abaixo estão em inglês: os analistas da Meta trabalham em inglês e aceitam respostas em inglês em formulários em português. Cada bloco vai no campo de mesmo nome. Antes de enviar, confira que os textos batem com o que o vídeo mostra.

## Descrição do negócio (aparece duas vezes, mesmo texto)

> Consultório Aberto is a Brazilian SaaS that gives small health and appointment-based businesses an AI receptionist on their own WhatsApp Business number, answering patients, booking appointments and sending reminders.

## whatsapp_business_messaging

**Descreva como seu aplicativo usa esta permissão ou recurso:**

> Each business connects its own WhatsApp Business number to Consultório Aberto through Embedded Signup. We use whatsapp_business_messaging to receive the messages their customers send to that number (via webhooks) and to send replies on the business's behalf: answers about services, prices and opening hours taken from the business's own catalog, appointment confirmations, and appointment reminders using approved utility templates. Replies are sent only inside the 24-hour customer service window or through approved templates, and the business can review, edit or approve each reply in our web panel before it is sent. Customers can stop receiving messages at any time by replying "PARAR", which we honor immediately. We never send unsolicited promotional messages and never share message content with third parties for advertising.

**Screencast (vídeo 1, até 2 minutos):** grave a tela do computador com o celular ao lado (ou duas gravações juntas).

1. Abra https://app.consultorioaberto.com.br e entre na conta de demonstração.
2. Mostre "Conversas" vazia ou com conversas antigas.
3. No celular de outra pessoa (número fictício de paciente), envie ao número do consultório: "Oi, quanto custa a primeira consulta?".
4. Mostre a mensagem chegando no painel e o rascunho de resposta do assistente.
5. Clique em "Enviar" (ou "Aprovar") e mostre a resposta chegando no WhatsApp do celular.
6. No celular, responda "PARAR" e mostre no painel que o cliente ficou marcado como "não quer receber avisos".

Fale ou mostre legendas em inglês curtas em cada passo, por exemplo: "Customer message received via webhook", "Reply sent through the Cloud API".

## whatsapp_business_management

**Descreva como seu aplicativo usa esta permissão ou recurso:**

> We use whatsapp_business_management to onboard each business's own WhatsApp Business Account through Embedded Signup: after the business authorizes our app, we read the phone number and account information, subscribe our app to the account's webhooks, register the phone number on the Cloud API, and create and check the status of the message templates the business needs (appointment confirmation and reminder). The business sees the connection status and template status in our panel. We only access the accounts that the business explicitly connected to our app, and the business can disconnect at any time.

**Screencast (vídeo 2, até 2 minutos):**

1. No painel, abra "WhatsApp" (menu Mais → WhatsApp) e clique em "Conectar WhatsApp".
2. Mostre a janela da Meta (Embedded Signup) abrindo: escolha do portfólio, da conta e do número, e as permissões pedidas. Se não der para concluir com um número novo, pare na tela de permissões e mostre a seguir o número já conectado.
3. Volte ao painel e mostre "Conectado: +1 555-186-0657" (número de teste da Meta, ligado ao Consultório Teste).
4. Abra o WhatsApp Manager (https://business.facebook.com/wa/manage/message-templates/) e mostre os modelos `agendamento_confirmado`, `lembrete_agendamento` e `reativacao_cliente`, criados pelo app.

## public_profile

> We use public_profile only to identify the business owner who logs in with Facebook during Embedded Signup (name and Facebook user ID), so we can link the connected WhatsApp Business Account to the right account in our panel. We do not use it for any other purpose.

## Ligações de teste de API

A Meta exige ao menos uma chamada com sucesso por permissão nos últimos 30 dias, feitas pelo nosso app.

- `whatsapp_business_management`: feitas em 30/11/2026 (leitura dos modelos e do número com o token do usuário do sistema do app; resposta 200).
- `whatsapp_business_messaging`: acontece sozinha quando o assistente responde uma mensagem no número conectado. Se o formulário ainda mostrar pendente, mande "oi" para o número do consultório e aprove o rascunho no painel.

O formulário mostra um ✓ ao lado de cada permissão quando a chamada foi registrada (pode levar até 24 horas).

## Instruções para o analista

Antes de enviar, criamos um acesso de revisor na conta de demonstração (e-mail e senha) e colamos aqui:

> Test account for the web panel: https://app.consultorioaberto.com.br — e-mail: [REVIEWER_EMAIL], password: [REVIEWER_PASSWORD]. The account is a demo business with fictitious data. The connected WhatsApp number is +1 555-186-0657, a Meta test number: the screencasts show the full reply flow, and the "Conversas" screen keeps the demo conversations. All patient data shown is fictitious.

## Também conferir antes de enviar

- Configurações do app → Básico: ícone 1024×1024, URL da política de privacidade (https://consultorioaberto.com.br/privacidade), URL dos termos, e-mail de contato, categoria "Negócios".
- Verificação da empresa no portfólio: concluída.
- Tratamento de dados: responda que os dados ficam em servidor próprio, que há subprocessadores (lista em `docs/legal/suboperadores.md`) e que não há venda nem compartilhamento para publicidade.
