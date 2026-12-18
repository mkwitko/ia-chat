# Verificação do app no Google (Google Agenda): passo a passo e textos para colar

Console: https://console.cloud.google.com/auth/overview (projeto do OAuth usado em `GOOGLE_CLIENT_ID`).

**Status (18/12/2026):** o Google pediu a lista de provedores de IA (Limited Use) e o dono respondeu ao e-mail; aguardando o retorno da verificação. Resposta enviada: único contrato de IA é o Vercel AI Gateway (ZDR e Disallow Prompt Training ligados; OpenAI, Anthropic, Mistral só transcrição), mais TypeSafe (Jev) direto; só os horários livres derivados do freebusy chegam ao modelo, nunca títulos de eventos; Gemini free e Groq só em lab/dev com dados fictícios. A política de privacidade (5.4) diz o mesmo.

Escopos pedidos (`packages/core/src/calendar/oauth.ts`):

| Escopo | Tipo | Para quê |
| --- | --- | --- |
| `https://www.googleapis.com/auth/calendar.events.freebusy` | Sensível | Ver horários ocupados da agenda escolhida |
| `https://www.googleapis.com/auth/calendar.events.owned` | Sensível | Criar, mudar e cancelar os eventos dos atendimentos |
| `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | Sensível | Listar as agendas para o profissional escolher uma |

Nenhum é "restrito": não há auditoria de segurança paga (CASA). O login com Google (`openid`, `email`, `profile`) não exige verificação.

## 0. Agora, antes do piloto: publicar sem verificar

Em **Público-alvo (Audience)**, clique em **Publicar app** (status "Em produção").

- Em "Teste", o refresh token expira em 7 dias e o piloto teria de reconectar toda semana.
- "Em produção" sem verificação: aparece a tela "O Google não verificou este app"; o profissional clica em **Avançado → Ir para Consultório Aberto (não seguro)**. Limite de 100 usuários até a verificação sair.

## 1. Identidade da marca (Branding)

- Nome do app: `Consultório Aberto`
- E-mail de suporte: `contato@consultorioaberto.com.br`
- Logo: 120×120 px, PNG, o mesmo ícone do site (`apps/site/public/`). Trocar o logo reabre a revisão.
- Página inicial: `https://consultorioaberto.com.br`
- Política de privacidade: `https://consultorioaberto.com.br/privacidade` (seção 5.4 traz a declaração de Uso Limitado que o Google exige)
- Termos de uso: `https://consultorioaberto.com.br/termos`
- Domínios autorizados: `consultorioaberto.com.br`
- Contato do desenvolvedor: `contato@consultorioaberto.com.br`

O domínio precisa estar verificado no Search Console com a mesma conta Google do projeto (o DNS já tem um registro `google-site-verification`; confira em https://search.google.com/search-console que a propriedade `consultorioaberto.com.br` aparece como sua).

## 2. Acesso a dados (Data access): justificativa dos escopos

Cole em inglês (os revisores trabalham em inglês):

> Consultório Aberto is a Brazilian SaaS that gives independent health professionals (chiropractors, physiotherapists, psychologists) an AI receptionist on WhatsApp that books appointments for them. Each professional connects their own Google Calendar so that the assistant only offers times when they are actually free and every booking appears in the calendar they already use.
>
> - calendar.calendarlist.readonly: right after connecting, we list the calendars the user owns so they can choose which one holds their appointments. We store only the chosen calendar's ID and name.
> - calendar.events.freebusy: before offering times to a patient, we read the free/busy blocks of the chosen calendar so we never offer a time that is already taken. We do not read event titles, descriptions or attendees.
> - calendar.events.owned: when an appointment is booked, rescheduled or cancelled in our panel or by the assistant, we create, update or delete that one event in the chosen calendar. We only touch events our app created.
>
> We request the narrowest scopes that cover this flow; the broader calendar and calendar.events scopes are not requested. Data is used only to provide this scheduling feature, is never sold, used for advertising or used to train AI models, and the user can disconnect at any time, which revokes the token and deletes it from our servers.

## 3. Vídeo de demonstração (YouTube, "Não listado", até 3 minutos)

Grave a tela do computador em inglês (legenda ou fala curta). O Google confere três coisas: o fluxo de consentimento completo, o **ID do cliente OAuth** visível na URL e o uso de cada escopo.

1. Abra https://consultorioaberto.com.br e mostre a política de privacidade (role até a seção 5.4). Legenda: "Privacy policy with Google API Limited Use disclosure".
2. Abra https://app.consultorioaberto.com.br e entre na conta de demonstração.
3. Vá até a tela **Google Agenda** (Meu consultório → Google Agenda) e clique em **Conectar Google Agenda**.
4. Na tela do Google, **pare e amplie a barra de endereço** para mostrar `client_id=...` e os escopos. Legenda: "OAuth consent screen, client ID visible".
5. Escolha a conta, mostre a lista de permissões e clique em **Continuar**.
6. De volta ao painel, mostre "Escolha a agenda dos atendimentos" e escolha uma. Legenda: "calendar.calendarlist.readonly: user picks which calendar to use".
7. Em outra aba, abra o Google Agenda e mostre um horário ocupado (crie um evento "Ocupado" amanhã às 10h antes de gravar).
8. No painel, em **Agenda → Novo agendamento**, mostre que amanhã 10h **não** aparece como livre. Legenda: "calendar.events.freebusy: busy times are not offered".
9. Marque um atendimento amanhã às 14h. Volte ao Google Agenda e mostre o evento criado. Legenda: "calendar.events.owned: booking creates an event".
10. Cancele o atendimento no painel e mostre o evento sumindo do Google Agenda. Legenda: "calendar.events.owned: cancel deletes the event".
11. Volte à tela Google Agenda e clique em **Desconectar**. Legenda: "User can disconnect; token is revoked and deleted".

Suba no YouTube como **Não listado** e cole o link no campo do vídeo.

## 4. Enviar

Em **Verification center**, clique em **Enviar para verificação**. O Google responde por e-mail ao contato do desenvolvedor, às vezes com perguntas: responda no mesmo fio. Prazo típico: alguns dias a 4 semanas.

## Conferir antes de enviar

- [ ] Status "Em produção" (passo 0).
- [ ] Domínio verificado no Search Console com a mesma conta do projeto.
- [ ] Política de privacidade publicada com a seção 5.4 (versão 1.3).
- [ ] URI de redirecionamento autorizada: `https://app.consultorioaberto.com.br/api/calendar/google/callback`.
- [ ] Só os três escopos acima na tela "Acesso a dados" (remova qualquer outro).
- [ ] Vídeo não listado, com o client ID aparecendo.
