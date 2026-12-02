# 10 — Painel e interface

Define o que cada tela contém e como se comporta. Não define aparência: cor, tipografia, espaçamento e tom visual saem da etapa E-08 e ficam em `DESIGN.md`, na raiz do projeto.

## Princípios

| ID | Regra |
|---|---|
| RN-50 | Celular primeiro. Toda tela é desenhada para 360 px de largura e depois ampliada. O profissional usa entre um paciente e outro, com uma mão |
| RN-51 | Instalável (PWA), com notificação push. No iOS, o push exige o app instalado na tela inicial: o onboarding orienta |
| RN-52 | Tudo o que o profissional precisa no dia cabe em quatro telas: início, conversas, agenda, clientes. Configuração fica fora do caminho |
| RN-53 | Toda tela tem os quatro estados desenhados: carregando, vazio, erro e com dados. O estado vazio explica o que fazer |
| RN-54 | Nenhuma ação destrutiva sem confirmação; toda ação tem retorno visível em até 100 ms. A confirmação é a janela do painel (nunca a do navegador). O que dá para desfazer (cancelar atendimento, tirar da lista de espera, remover folga, descartar pergunta) sai da tela na hora com "Desfazer" por 6 s, e só então vai ao servidor; o que não dá (desconectar, remover da equipe, registrar pedido para parar) pede confirmação. Todo erro diz o que houve, o que fazer e, quando uma alteração falhou, traz "Tentar de novo" |
| RN-55 | Acessibilidade: contraste AA, alvos de toque de 44 px, navegação por teclado, leitor de tela, respeito a "reduzir movimento" |
| RN-56 | Textos em português do Brasil, na segunda pessoa, sem termo de software. "Assistente", nunca "bot", "agente" ou "IA" sozinha |
| RN-57 | Nada de enfeite sem função: sem gradiente decorativo, sem cartões idênticos com ícone, sem emoji como ícone, sem números de vaidade |
| RN-58 | Fuso do tenant em toda data e hora exibida |

## Navegação

Barra inferior no celular, lateral no computador. Cinco itens (a versão enxuta do MVP; cabe em 360 px com `grid-cols-5`):

1. **Início** (o que precisa de você, o mês em quatro números, atalho para os resultados)
2. **Conversas** (com contador de pendências)
3. **Agenda**
4. **Clientes**
5. **Mais**: Meu consultório, Assistente, Equipe, Conta e Ajuda (até cinco entradas; árvore em `docs/design/ia.md`)

Decisão (25/11/2026): não há aba "Resultados". Os números do piloto ficam numa seção "Resultados do mês" (`/resultados`), aberta pelo link no Início, por uma linha em Mais no celular e por um item da lateral no computador (rodada 5, 30/11/2026), para não passar de cinco itens e não virar painel de métricas. "Mais" continua com o nome e os itens de configuração que já tinha.

Volta à configuração (decisão do dono, 25/11/2026): enquanto a configuração guiada tiver passo pendente, "Primeiros passos · X de N" com barra de progresso fica no topo da lateral (computador), como primeira linha de Mais (a faixa fina do celular saiu na rodada 3, 26/11/2026: lotava a primeira tela de toda página); o Início mostra "Próximo passo" com o passo atual e um botão. Tudo some quando a configuração termina. O cartão e a faixa saem de Meu consultório, que mostra a sua própria contagem ("Faltam N itens"), para não haver dois números diferentes na mesma tela. `/configuracao` não é aba: o item ativo é Mais.

Configuração guiada sobre as telas reais (decisão do dono, 02/12/2026: "não precisamos de uma tela de /configuracao e sim ir guiando o usuário nas telas que ele já teria normalmente"): `/configuracao` não tem mais tela própria; abre a página real do passo atual (Sua área, Buscar meus dados, Conta, WhatsApp, Serviços, Horários, Simulador, Recursos, Assistente, Conversas) e uma barra de guia fixa no rodapé mostra "Passo X de N", o que fazer, "Por que isso importa", Voltar, Pular (quando pode esperar) e Continuar. Continuar relê o servidor antes de seguir, então vale o que foi salvo na própria página. O que a página real não tem fica dentro da barra: o campo de CPF/CNPJ, os exemplos da área em Serviços, o atalho e os avisos antes de ligar, o "mande um alô" em Conversas. "Sair e continuar depois" dobra a barra num botão "Continuar configuração (X de N)"; o passo da barra e a dobra ficam só no navegador, o progresso de verdade é o do servidor. Ao fim, `/configuracao` mostra o resumo "Pronto".

Lateral no computador (decisão do dono, 26/11/2026): nome do consultório, o cartão de configuração (quando pendente), Início, Conversas, Agenda, Clientes e Resultados e o grupo recolhível **Mais** (o mesmo nome do celular, decisão de 30/11/2026) no lugar do item Mais. O grupo abre sozinho quando uma página de ajuste está ativa. No rodapé, a situação do atendimento em palavras e uma fileira só de ícones (decisão do dono, 02/12/2026): tema, atalhos do teclado e Sair, cada um com `aria-label` e `title`. O topo mostra só o nome do consultório. No celular, Mais abre a mesma lista.

Lateral recolhível (decisão do dono, 30/11/2026): um botão no topo da lateral ("Recolher o menu" / "Abrir o menu", com `aria-expanded`) a reduz a um trilho só de ícones. No trilho cada item mantém o nome acessível e uma dica (`title`), o destaque do item ativo e os contadores (o número de Conversas; um ponto quando há algo esperando em Mais). A escolha fica guardada no navegador. **Telas com um segundo painel lateral** (hoje Conversas, com a lista e a conversa lado a lado; Clientes abre a ficha em outra página e não conta) **começam com a lateral recolhida**; o profissional pode abrir, e essa escolha também fica guardada, separada da das outras telas.

Aparência (decisão do dono, 02/12/2026, substitui a de 30/11): um botão de ícone de 44 px que mostra o outro tema (lua no claro, sol no escuro) e troca para ele, com `aria-label` "Usar tema escuro" ou "Usar tema claro". Fica no rodapé da lateral (computador) e em Mais, com o texto ao lado (celular). Até a pessoa tocar, o painel segue o tema do aparelho; voltar ao mesmo tema do aparelho volta a segui-lo.

Ajustes para quem nunca usou um sistema assim (decisão do dono, 26/11/2026, depois de "está difícil de fazer a configuração e encontrar as coisas"): o grupo tem no máximo cinco entradas, **Meu consultório**, **Assistente**, **Equipe** (só o dono), **Conta** e **Ajuda** (e Operador para quem é operador). Cada página de ajuste é um **resumo**: uma linha por assunto, com o valor atual em palavras ("Ter a Qui, 7h–20h") e a situação ("Feito", "Falta configurar" ou "Opcional"); a primeira linha que falta configurar leva o único botão cheio da tela. Tocar numa linha abre um **editor só daquele assunto**, numa rota própria: uma coluna de até 560 px, os 2 a 4 campos essenciais, o resto em "Mais opções", um "Salvar" e um "Voltar"; salvou, volta ao resumo. Listas (serviços, endereços, quem atende) salvam item a item, sem "Salvar" da página. Cada coisa mora num lugar só: o Google Agenda saiu da Disponibilidade e das Conexões e virou uma linha de Meu consultório; a Disponibilidade saiu da Agenda e virou Meu consultório › Horários. Os endereços antigos redirecionam mantendo a consulta (`/agenda/disponibilidade` → `/mais/consultorio/horarios`, `/mais/perfil` → `/mais/consultorio`, `/mais/servicos` → `/mais/consultorio/servicos`, `/mais/conexoes` → `/mais/consultorio/whatsapp`, `/mais/plano-e-uso` e `/mais/assinatura` → `/mais/conta/...`, `/mais/retorno` → `/mais/assistente/retorno`).

Atalhos de teclado (computador, 26/11/2026): "/" procura um cliente, "n" abre um novo agendamento, "j" e "k" passam de conversa, "a" assume a conversa aberta, "?" mostra a lista (também em "Atalhos do teclado", no rodapé da lateral). Uma tecla, sem modificador, e nunca enquanto se escreve ou com uma janela aberta.

Textos e idioma (decisão do dono, 26/11/2026): todo texto do painel mora em recursos por idioma (`defineMessages` em `apps/web/src/i18n`), com pt-BR como padrão e en-US como esqueleto que cai no pt-BR chave a chave. Dicionário tipado próprio, sem biblioteca: as mensagens já eram objetos e funções (plurais, valores), o compilador confere cada chave, e nenhuma dependência resolve isso em menos linhas. Datas, números e dinheiro sempre por `Intl` com o idioma ativo. A escolha do idioma (`ca-locale` no navegador) é lida ao abrir; ainda não há seletor na tela (só pt-BR é produto).

Ajuda na tela (26/11/2026): cada tela do dia a dia tem um "?" ao lado do título que abre o artigo da Central de ajuda sobre ela, e uma dica curta na primeira visita, que some com "Entendi" (guardada no navegador). Rodada 3: a dica só aparece depois que a configuração termina; antes, a primeira tela já tem o próximo passo.

Faixa de alerta no topo, acima de tudo, quando algo impede o atendimento (no máximo uma faixa por vez): WhatsApp desconectado, Google expirado, pagamento da Meta ausente, assinatura vencida, franquia estourada. Cada alerta tem um botão que leva à correção.

## Telas

### Conversas (inbox)

- Lista: nome ou telefone, trecho da última mensagem, hora, e um indicador de quem está com a conversa (assistente, você, aguardando sua aprovação, aguardando você).
- Filtros: todas, precisam de você, com o assistente.
- Ordem: primeiro as que precisam do profissional.
- Vazio: "Nenhuma conversa ainda" com o link para testar no simulador.

- Redesenho de 26/11/2026: filtros em pílulas com a contagem ("Para você (2)"; em Conversas as pílulas são compactas e cabem numa linha na coluna da lista) que quebram linha em vez de rolar de lado; "?" de ajuda e dica de primeira visita.

### Conversa

- Mensagens com autoria distinguível sem depender só de cor: paciente, assistente, profissional, sistema.
- Áudio com a transcrição logo abaixo. Imagem e documento abrem em tela cheia.
- Barra de controle fixa: "Assumir" quando está com o assistente; "Devolver ao assistente" quando está com o profissional.
- **Rascunho para aprovação** (nível "aprovar antes de enviar"): a resposta sugerida aparece acima do campo de texto com três ações de um toque: enviar, editar, descartar.
- Campo de texto para responder pelo painel. Enviar por aqui também assume a conversa.
- Linha do tempo mostra eventos: assumiu, devolveu, agendou, cancelou, transferiu.
- Atalho para o contato: agendamentos futuros e passados, opt-out, exportar e eliminar dados.

- Assumir e Devolver mostram um aviso do que mudou com "Desfazer" (volta como estava). "Assumir" é botão secundário: o principal da tela é o da resposta para aprovar. Descartar a resposta do assistente pede confirmação na janela do painel; enviar e descartar confirmam com aviso.

### Agenda

- Dia por padrão no celular; semana no computador.
- Agendamento mostra paciente, serviço e estado (confirmado, aguardando sinal, não sincronizado com o Google).
- Toque num horário livre cria agendamento manual; toque num agendamento permite remarcar ou cancelar.
- Compromissos vindos do Google aparecem com o título do evento (decisão do dono, 02/12/2026: "só aparece ocupado mas não aparece o que é"; antes, "ocupado, sem detalhes"). A mesma chamada lê os eventos da agenda escolhida no intervalo (`events.list`, permitido pelo escopo `calendar.events.owned` que já pedimos para criar os atendimentos) e divide cada período ocupado em um bloco por evento, com o título, recortado ao período (três reuniões às 10h, 10h30 e 11h são três blocos, não um "ocupado" só). Cada bloco usa a cor que o evento tem no Google (`colorId`, paleta de eventos do Google; sem cor própria, o azul padrão do Google), em tom suave com a borda esquerda na cor cheia (decisão do dono, 02/12/2026). Na grade, eventos que se sobrepõem ficam lado a lado, e tocar num bloco abre um cartão com o título, o horário e "Da sua agenda do Google". A barra da Agenda tem um botão de atualizar, que recarrega os atendimentos e os eventos do Google na hora. O freeBusy continua decidindo o que está ocupado; evento marcado como "livre" no Google não dá título; sem título, o bloco segue "Ocupado". Os títulos só vão para a tela de quem vê a agenda: nunca para log, modelo ou banco. Implementação (01/12/2026): chamada própria, `GET /api/agenda/google-busy?from=&days=`, separada da agenda para que um Google lento não a segure. Para cada profissional com Google conectado (H-45) ela consulta o freeBusy  e tira o tempo dos nossos atendimentos, cujos eventos nós escrevemos lá (inclusive quando o Google junta um compromisso colado ao atendimento num bloco só). Cada bloco aparece na lista do dia, em ordem de horário com os atendimentos, como "Ocupado no Google Agenda · até HH:MM", apagado e sem toque; em "Todos" leva as iniciais de quem é. Google desconectado, revogado (a integração passa a pedir reconexão e a faixa de alerta avisa), com erro ou sem resposta em 6 s: a agenda aparece sem os blocos.
- Acesso a disponibilidade, bloqueios e modo férias.
- Implementação (E-23): lista feita à mão, sem Schedule-X (sem dependência nova): dia no celular e semana como sete seções de dia, a partir do dia escolhido (`/agenda?dia=AAAA-MM-DD&visao=semana`). Em vez de tocar num horário livre da grade, o botão "Novo agendamento" abre o formulário com os horários livres do dia (mesmo `availableSlots` do assistente) e o toque no atendimento abre remarcar e cancelar. Com o Google Agenda conectado (E-21) os horários ocupados lá saem da lista de livres; a seção "Google Agenda" da tela Disponibilidade conecta, escolhe a agenda, mostra o estado e desconecta, e uma faixa de alerta pede para reconectar quando o token cai. A tela "Disponibilidade, bloqueios e férias" (hoje Meu consultório › Horários, `/mais/consultorio/horarios`; o Google Agenda ficou na própria linha de Meu consultório) edita os horários da semana, os bloqueios, as férias e o horário do resumo noturno. Horários (decisão do dono, 02/12/2026, "melhorar tela de horários"): no topo, "Sua semana", uma barra por dia (segunda a domingo) com as horas abertas em jade sobre a régua das 7h às 20h (ou mais, se houver horário fora) e o texto ao lado ("9h–18h", "Não atende"); ela acompanha a edição, antes de salvar. Sem horário salvo, a tela já começa com segunda a sexta, das 8h às 18h (o mesmo que os dias marcados em "Mesmo horário em vários dias" mostram), pronto para salvar. "Dia a dia" fica sempre aberto, com título e uma frase, no lugar da barra dobrável "Ajustar dia a dia". Cada dia é uma linha: o nome, os horários (remover é um ícone de lixeira) e "+ Intervalo" (ou "+ Atender" num dia fechado). Rodada 3 (26/11/2026, uma tarefa por editor): Horários tem só a semana e um "Salvar" ("Mesmo horário em vários dias" vale na hora, sem botão de aplicar, e a frase "Depois de salvar" mostra o resultado); "Folgas e férias" (`/mais/consultorio/horarios/folgas`) e, na Clínica, "Quem faz cada serviço" (`/mais/consultorio/horarios/servicos`) abrem em páginas próprias; o horário do resumo noturno foi para Conta › Avisos.
- Grade de horários (decisão do dono, 02/12/2026): no computador, a visão Semana deixa de ser sete listas e vira uma grade, com as horas na lateral e sete colunas (segunda a domingo). Cada atendimento é um bloco na altura e no tamanho do horário: jade quando o assistente marcou, neutro quando foi você, laranja de atenção quando já começou e ainda falta marcar Compareceu ou Faltou. Atendimentos que se sobrepõem dividem a coluna lado a lado. Ocupado no Google Agenda aparece como bloco tracejado com o título do evento (ou "Ocupado" sem título); bloqueios e férias, como faixa hachurada com o motivo. O dia de hoje tem a data num círculo cheio e uma linha do "agora". A grade mostra no mínimo das 8h às 19h e se estende para caber o que houver. No cabeçalho de cada dia, "N a marcar" mostra as presenças pendentes. Tocar no cabeçalho ou num bloco abre aquele dia na visão Dia, que continua em lista, com Compareceu, Faltou, "Todos compareceram", remarcar e cancelar. Tocar num espaço livre da coluna abre o novo agendamento naquele dia. A fila de espera fica abaixo da grade. O celular não muda: faixa da semana sobre a lista de um dia.
- Agenda por profissional (H-45): com mais de um profissional, a Agenda ganha o filtro "Todos / cada profissional" (`?profissional=`); em "Todos" cada atendimento mostra as iniciais e "com {nome}". Profissionais se distinguem por iniciais e nome, não por cor. No novo agendamento, os horários livres trazem as iniciais de quem atende; com o filtro num profissional, só os dele; remarcar fica com o mesmo profissional. Em Disponibilidade, a troca de profissional no topo leva aos horários, aos "Serviços que atende" (todos, ou os marcados) e aos bloqueios e férias de cada um; em Meu consultório › Google Agenda, a mesma troca no topo leva à conexão de cada profissional (cada um conecta o próprio Google; H-45). Em Perfil > Quem atende, cada profissional tem o link "Horários e serviços"; adicionar além do plano mostra o aviso do plano Clínica; com dois ou mais, uma frase diz que cada profissional além de dois soma R$ 147 por mês à assinatura, a partir da próxima fatura (H-67).
- Lista de espera (M-09): cada dia mostra, abaixo dos atendimentos, quem pediu para ser avisado se abrir um horário (nome, serviço, até quando), com "Tirar da lista". Na semana a explicação some e ficam só os nomes. Entradas vêm só do assistente.

- Redesenho de 26/11/2026: "Novo agendamento" é o único botão principal, ao lado do título; a barra tem só anterior / dia por extenso / próximo e "Hoje" (Dia/Semana só no computador); o link para horários e folgas desceu para baixo da lista; cada atendimento mostra a seta que indica que abre; o filtro de profissionais quebra linha. Cancelar sai na hora com "Desfazer" por 6 s. Rodada 3 (26/11/2026): no celular, uma faixa com os sete dias a partir do dia escolhido (dia da semana, data e quantos atendimentos) fica sobre a lista de um dia; tocar num dia mostra a lista dele, e as setas andam uma semana.

### Início

Substitui o antigo "Hoje" (`/inicio`; `/hoje` redireciona). Redesenho de 26/11/2026 (dono: "uma tarefa por tela", usuário extremamente leigo): uma área de situação, depois uma lista do que fazer.

Rodada 4 (30/11/2026, crítica do `impeccable`, 28/40): o Início é "a próxima coisa a fazer". No topo, um só cartão com o que vem primeiro: conversa com **possível urgência** (segurança sempre na frente, em `--danger`), depois o que impede o atendimento, depois quem espera por você (conversa ou resposta para aprovar), depois o passo da configuração ou o primeiro pagamento, depois "Veio ou faltou?" com os botões ali mesmo. Sem nada, "Nada esperando por você agora." O resto fica abaixo e dobrado: "Outras coisas esperando você (N)" e "Veio ou faltou? (N)" (com "Todos compareceram"); Hoje, a sugestão e a situação do atendimento (assistente e WhatsApp, fora de qualquer cartão) ficam como secundários. A conversa que veio por urgência ou por pedido de humano mostra o motivo em texto e ícone ("Possível urgência", "Pediu para falar com você") na linha da lista, no Início e no topo da conversa, que traz um aviso com o que o assistente já disse ao paciente; o motivo (`handoffReason` na API, vindo do `control_reason` `safety` ou `agent_handoff`) continua enquanto a conversa espera, mesmo depois de lida, e some quando o profissional responde ou devolve. Urgência vai primeiro na lista. Quando há resposta para aprovar, o "Enviar" do rascunho é o único botão principal ("Enviar não tira a conversa do assistente"); o do campo de resposta vira "Enviar a minha e assumir", em contorno.

Rodada 3 (26/11/2026, celular cheio demais): o quadro só fica no topo quando algo não pode esperar (problema, configuração pendente, fim do teste); "Tudo funcionando" e a sugestão descem para o fim (no computador, a coluna da direita, sob Hoje). Saíram os atalhos e o "Este mês": o Início termina com um link só, "Ver como foi o mês" (Resultados). "Pacotes no fim" virou uma linha de Precisa de você ("N clientes com o pacote no fim", abre o cliente ou a lista).

- **Quadro de situação** (um só): mostra a coisa mais importante agora, com um botão. Ordem: o que impede o atendimento (WhatsApp desconectado, Google expirado, notificações desligadas) em vermelho; senão o próximo passo da configuração com a barra; senão, sem o primeiro pagamento, "Falta o primeiro pagamento para o assistente começar a atender" com o botão para a Assinatura (decisão do dono, 30/11/2026: sem teste grátis, H-54); senão uma sugestão de melhoria (uma por vez, no lugar da antiga lista "Para deixar o assistente ainda melhor"); senão "Tudo funcionando". Embaixo, sempre, a situação em palavras: assistente, WhatsApp e, antes do primeiro pagamento, "Assistente liga após o primeiro pagamento". No Início a faixa de alerta do topo não aparece, porque o quadro já mostra o mesmo alerta; a faixa de teste ativo saiu de todas as telas (a contagem mora no quadro e no rodapé da lateral).
- **Precisa de você**: conversas aguardando, respostas para aprovar (sem repetir as que já aparecem como conversa), atendimentos das próximas 48 h sem confirmação, perguntas que o assistente não soube e quem conversou e não agendou e pode ser retomado (link para Clientes; nenhuma mensagem sai sozinha daqui). e os clientes com o pacote no fim (H-43). Depois, "Veio ou faltou?" (atendimentos que já passaram, com os dois botões ali mesmo). Item vazio some; sem nada, "Nada esperando por você agora".
- **Hoje**: os atendimentos do dia.
- **Primeiro atendimento do assistente**: na primeira vez que alguém marcado pelo assistente comparece, um cartão jade com o visto que entra uma vez ("O assistente marcou um atendimento sozinho, e a pessoa veio.") e "Que bom!"; aparece uma vez por conta (rodada 3: `tenants.first_booking_seen_at`, gravado por `POST /api/home/first-booking-seen`; antes era por navegador).
- **Painel do mês** (decisão do dono, 02/12/2026: "tem muito espaço em branco, vamos fazer dele um dashboard"): para quem vê Resultados, abaixo de "Para você" e "Hoje na agenda", quatro números do mês com o do mês passado embaixo (Conversas no mês, Agendamentos feitos, Faltas, Primeira resposta; mesmas contas e mesma amostra mínima de Resultados) e, no computador, dois desenhos: a agenda de 7 dias para trás a 7 para frente, uma barra por dia (vieram, faltaram, agendados) com o dia de hoje marcado, e "Quem respondeu as conversas". No celular os quatro números ficam numa fileira que desliza para o lado. O quadro "Conversas no mês" sai da fileira do dia (o número está no painel); a recepcionista continua vendo só esse quadro. Na conta ainda sem contatos o painel também aparece (com zeros e "Nenhum atendimento nessas duas semanas."), e o texto de boas-vindas fica ao lado da situação do atendimento no computador. A próxima coisa a fazer continua no topo.
- **Ver como foi o mês**: o único link para os números (Resultados). Novo agendamento fica na Agenda e na tecla "n"; testar o assistente, em Mais › Assistente.

### Clientes

Lista (`/clientes`) e ficha (`/clientes/:id`) de quem já falou com o consultório. Poucos campos, quase tudo automático.

- Lista: nome ou telefone, origem (só quando não é "WhatsApp direto", o caso comum; rodada 3, 26/11/2026), status, último contato, próximo atendimento, "pediu para parar" e quantos atendimentos teve (recorrência é contagem, não etapa). Busca por nome ou telefone e filtro por status.
- **Status** (no máximo quatro, derivados de fatos; ver H-31): **Novo contato**, **Agendado** (tem atendimento marcado), **Cliente** (compareceu ao menos uma vez), **Não agendou** (sem mensagem e sem agendamento há mais de 3 dias, ou só teve agendamentos cancelados ou faltas: é a lista de recuperação). Manual, auditado: **Sem retorno** (antes "Perdido"; o valor interno continua `lost`), com um motivo de lista fixa (preço, distância, escolheu outro profissional, não precisa mais, número errado, outro); vale até chegar mensagem ou agendamento novo, ou até "voltar ao status automático".
- **Origem**: WhatsApp direto, indicação (com código), site, anúncio, importado, cadastro manual. Só a evidência define sozinha: mensagem que chega é "WhatsApp direto" e cadastro pelo painel é "manual". Indicação, site e anúncio o profissional escolhe na ficha (anúncio automático só quando a Meta mandar o dado de origem, o que ainda não lemos). Nunca se deduz campanha sem prova.
- Ficha: conversa (link), atendimentos com "compareceu/faltou", pacotes ("Pacote 4 sessões: 2 de 4 usadas", data, pago, histórico, ajuste de uma sessão com motivo de lista fixa e "Registrar pacote" a partir dos pacotes do perfil com sessões; H-43), histórico de consentimento (aceitou/pediu para parar, categoria, origem, data, quem), histórico do status, origem e perdido.
- **Dados lidos de um documento** (H-53, recurso `ocr_id_card`, plano Pro): quando o cliente manda a foto de RG, CNH ou carteirinha, a ficha mostra nome, CPF e data de nascimento lidos, cada um com o que a ficha já tem ("Na ficha: ..."), uma caixa por campo, "Levar para a ficha" e "Descartar". Só o dono e o profissional decidem (H-55). `GET /api/customers/:id/readings` e `POST /api/customers/:id/readings/:readingId` com `{ accept: [...] }` (lista vazia descarta). CPF e nascimento ficam em `contacts.document` e `contacts.birth_date`; a auditoria guarda só quais campos foram aceitos.
- **CRM administrativo** (H-58, recurso `crm`, plano Pro, nasce ligado): na ficha, **Etiquetas** (palavras curtas livres do dono: até 10 por cliente, 30 caracteres cada, sem repetir com outra caixa; tocar numa etiqueta a tira; salva na hora) e **Anotação particular** (até 2.000 caracteres, botão "Salvar anotação"). A anotação mostra, sob o campo, o aviso de que não é lugar de queixa, diagnóstico nem dado de saúde ([11](11-pequenos-negocios.md), "Limite de dado de saúde"). Na lista, uma segunda fileira de pílulas filtra por etiqueta (só aparecem as que existem) e as etiquetas aparecem na linha do cliente; a anotação nunca aparece na lista. **Etapa**: o CRM reaproveita o status que já existe (`ContactStageEvent`/`PipelineStage`, H-31), sem criar outro: lead = Novo contato, agendado = Agendado, paciente = Cliente, inativo = Não agendou ou Sem retorno; os nomes na tela não mudaram e o filtro por status é o de sempre, para todos os planos. A anotação e as etiquetas **nunca** vão para o modelo, para relatórios nem para logs; a auditoria registra só que a anotação mudou. `GET /api/customers/tags` → lista de etiquetas em uso; `PATCH /api/customers/:id/crm` com `{ tags?, notes? }` (texto vazio apaga a anotação; permissão de marcar na agenda); `GET /api/customers?tag=` filtra. Com o recurso desligado (ou fora do plano) as três rotas respondem 403 `feature_off`, a ficha e a lista não trazem etiquetas nem anotação (o que foi salvo volta quando o recurso volta) e a tela não mostra as seções.
- **Saúde fora daqui**: não existe campo de queixa; o texto das mensagens não aparece na lista nem na ficha. A anotação particular do CRM tem aviso visível e fica fora do contexto do assistente.

- Redesenho de 26/11/2026: busca com "/" no computador; etapas em pílulas que quebram linha (mesmo componente de Conversas e Resultados). Ficha: telefone e etapa, "Abrir a conversa no WhatsApp" como botão principal, Atendimentos e Pacotes; origem, pedido para parar, histórico e "Perdeu este cliente?" ficam dobrados em "Origem, pedido para parar e situação".

### Reativar clientes

`/clientes/reativar` (H-57, recurso `reactivation`, plano Pro). A entrada é o botão "Reativar clientes" no alto de Clientes; com o recurso desligado ele não aparece e a API responde 403 `feature_off`. Uma tarefa por tela: a lista de quem não volta há muito, para o dono revisar e enviar.

- Em cima, "Sem visita há" em pílulas (60, 90 ou 180 dias; padrão 90, `tenants.reactivation_days`, a API aceita de 30 a 730). Depois, "Marcar todos / Desmarcar todos" e uma linha por cliente com caixa (todos nascem marcados), nome, telefone e "Última visita em ...". No fim, quantos estão marcados, o custo estimado (marcados × preço Meta de marketing, `MARKETING_MILLI_CENTS`, arredondado para cima em centavos; é cobrado pela Meta direto ao cliente) e o botão "Enviar N convites", com uma confirmação antes. Sem ninguém na lista, uma frase explica quem aparece.
- Quem aparece: compareceu (`appointments.status = completed`) e a última visita foi há mais de N dias; **tem aceite de marketing registrado** (último `consent_events` da categoria `marketing` é `opt_in`; H-36); sem pedido para parar (`opt_out_at` e último evento `all`); sem atendimento marcado no futuro; sem convite de reativação nos últimos 180 dias. Mais antigo primeiro, até 200 por tela.
- Envio: **um** template por cliente marcado (`reativacao_cliente`, [03](03-whatsapp-e-conversa.md)), um cliente por transação, sob a trava da conversa (precisa estar com o assistente). Cada envio grava uma linha em `reactivation_sends` (o livro: nenhum cliente recebe dois dentro do prazo, nem por toque duplo) e a mensagem na conversa. Aceite, pedido para parar, agenda e prazo são conferidos de novo na hora de enviar. Sem template aprovado ou sem WhatsApp oficial conectado, o envio falha de forma explicada e nada é gravado. Não há envio automático nem agendado.
- API: `GET /api/reactivation` → `{ inactiveDays, defaultDays, unitMilliCents, limit, candidates: [{ id, name, phone, lastVisitAt }], feature }`; `PUT /api/reactivation/settings` com `{ inactiveDays }`; `POST /api/reactivation/send` com `{ contactIds }` → contagem por resultado (`sent`, `not_eligible`, `no_conversation`, `human_control`, `channel_blocked`, `failed`). Ler exige a permissão de agenda (leitura); mudar e enviar, a de marcar na agenda. Cada ação grava auditoria só com contagens; o texto e o nome nunca vão para log.

### Presença

No atendimento que já começou, o profissional marca "Compareceu" ou "Faltou" (na ficha do cliente, no Início e na Agenda); dá para corrigir. Alimenta o status "Cliente" e a taxa de faltas. Atendimento futuro ou cancelado não pode ser marcado.

### Resultados do mês

`/resultados`, filtro de período (este mês, mês passado, últimos 90 dias). Só dados reais; abaixo de 5 casos aparece "Ainda poucos dados" com as contagens, nunca um percentual. Rodada 3 (26/11/2026): sob cada número, uma frase simples com a contagem ("Ninguém faltou nos 6 atendimentos marcados.", "Falta marcar se 4 pessoas vieram."), sem jargão ("mediana", "dividido por"); as fórmulas e o aviso de linha de base ficam juntos em "Como calculamos", dobrado no fim da página.

Relatório completo (decisão do dono, 02/12/2026: "não entendi o ponto dela agora que já temos o dash no início"): o Início mostra o mês num relance; Resultados é o relatório. Some o bloco "O principal" (repetia o Início) e o "Ver todos os números" dobrado. Depois do período, quatro seções abertas, cada uma num cartão com ícone: **Conversas e assistente** (conversas, primeira resposta, passaram para você, sem resposta agora, resolvidas só pelo assistente e o anel "Quem respondeu"), **Agenda** (agendamentos feitos, faltas, remarcações, cancelamentos, de quem já era cliente e a barra "Como foram os atendimentos"), **Clientes** (contatos novos, novos que agendaram, retomados, indicações, a barra "De onde vêm os contatos" e "Contatos por status") e, no Pro, **Dinheiro** (dinheiro recuperado com as semanas e o custo do assistente por conversa). Em "Este mês", os números de contagem trazem embaixo o do mês passado. As regras de amostra mínima e "Como calculamos" não mudam.

Por profissional (plano Clínica, "Relatório por profissional", 01/12/2026): com dois ou mais profissionais, logo abaixo de "O principal", a seção "Por profissional" lista cada um (o mais antigo primeiro) com "N marcados · N vieram · N faltaram", pelas mesmas regras dos totais (marcados no período sem contar remarcação; vieram e faltaram pelos atendimentos do período). Com um profissional, a seção não aparece.

| Número | Fórmula |
|---|---|
| Conversas | conversas com ao menos uma mensagem do paciente no período; o cartão "Conversas no mês" do Início usa a mesma conta (`activeConversations`, com teste que compara os dois) |
| Contatos novos e por origem | contatos criados no período |
| Primeira resposta (mediana) | das conversas abertas no período (primeira mensagem do paciente dentro dele) que foram respondidas, o tempo até a primeira resposta do assistente ou do profissional |
| Passaram para você (taxa de transferência) | conversas do período em que o profissional entrou: urgência, pedido de passar, assumir (painel ou celular), resposta dele ou rascunho aprovado (spec 11, métrica 5) ÷ conversas do período. O anel "Quem respondeu as conversas" usa os mesmos números: "Só com o assistente" e "Passadas para você" |
| Agendamentos feitos / remarcações / cancelamentos | atendimentos novos criados / criados no lugar de um cancelado (M-09) / cancelados e não remarcados, no período |
| Taxa de faltas | faltou ÷ (compareceu + faltou), só atendimentos com presença marcada; a tela diz quantos ficaram sem marca |
| Recuperados | contatos que estavam em "Não agendou" e agendaram no período |
| Retornos | atendimentos criados no período para quem já tinha comparecido antes |
| Indicações | contatos criados no período com origem indicação |
| Sem resposta agora (métrica 2) | conversas esperando resposta há mais de 2 h, no momento (não depende do período) |
| Resolvidas só pelo assistente (métrica 4) | das conversas que o assistente respondeu no período, as que não passaram pelo profissional (mesmos caminhos de "Passaram para você") |
| Contatos novos que agendaram (métrica 7) | contatos novos com ao menos um atendimento não cancelado ÷ contatos novos |
| Contatos por status (métrica 11) | todos os contatos pelo status de hoje (o mesmo de Clientes) e há quantos dias estão nele (mediana) |
| Custo do assistente por conversa (métrica 15) | custo de IA do período em reais (H-09) ÷ conversas |
| Dinheiro recuperado (H-41) | atendimentos agendados pelo assistente, marcados "Compareceu" e com início no período, somados pelo preço do serviço; quantos foram agendados com o consultório fechado; detalhe por semana (segunda a domingo, hora local). Estimativa pela tabela de preços, não valor recebido |

Aviso fixo de linha de base: os números começam na data do primeiro registro; para comparar com antes do assistente, o profissional anota hoje o que tem. Pedidos de agendamento ainda não são medidos (nada os registra).

- Redesenho de 26/11/2026: o dinheiro recuperado e "O principal" (conversas, agendamentos, faltas, tempo de resposta, conversas que passaram para você) ficam à vista; o resto (por semana, contatos novos, remarcações, cancelamentos, retomados, de quem já era cliente, sem resposta agora, resolvidas só pelo assistente, contatos novos que agendaram, custo por conversa, origem, contatos por status) fica em "Ver todos os números".

### Qualidade da semana

`/resultados/qualidade` (H-59, recurso `quality_report`, Pro, ligado por padrão). Só o dono vê. Um link "Qualidade da semana" aparece no topo de Resultados quando o recurso está ligado (em Recursos, com o link "Abrir relatório"); desligado, o link some e a API responde 403 `feature_off`. A tela mostra a última semana fechada (segunda a domingo): conversas, passaram para você, conversas sem resposta, respostas que o assistente deixou para você, tempo até a primeira resposta (mesmas regras de amostra mínima de Resultados) e, abaixo, "Perguntas para ensinar ao assistente": as perguntas sem resposta mais repetidas, com um link para a base de conhecimento (`/mais/assistente/base`), onde o dono escreve a resposta. Sem relatório ainda, diz que o primeiro sai na próxima segunda. O lote que grava a semana está em [04](04-agentes-e-ia.md) ("Relatório de qualidade semanal"); só contagens, sem texto de mensagem.

### Assistente

`/mais/assistente`, resumo no padrão de ajustes (decisão do dono, 26/11/2026), uma linha por assunto, cada uma com o seu editor:

- **Quanto ele faz sozinho** (`/autonomia`): automático, aprovar antes de enviar, desligado. A descrição de cada nível diz o que acontece na prática. "Desligado" aparece como "Falta configurar".
- **Como ele se apresenta** (`/apresentacao`): como assistente virtual (com o nome), como a recepção ou como você, com a prévia da primeira mensagem.
- **Jeito de escrever** (`/tom`, era "Tom de voz"): mensagens de exemplo e as quatro perguntas. "Opcional" até ser preenchido.
- **O que ele sabe responder** (`/base`, era "Base de conhecimento"): perguntas e respostas; "Falta configurar" enquanto houver pergunta esperando você.
- **Mensagens automáticas** (`/retorno`, era "Retorno e avaliações"): retorno a quem sumiu (espera e texto confirmado) e pedido de avaliação (espera e link). Ligar e desligar fica em Recursos (H-56): cada bloco mostra "Ligado." ou "Desligado." (ou o plano que tem o recurso) e o link "Ligar ou desligar em Recursos".
- **Testar o assistente** (`/simulador`, era "Simulador").
- **Perguntas que o assistente não soube**: o assistente registra a pergunta (`registrar_duvida_sem_resposta`) como item inativo, sem resposta, de origem `unanswered`. A tela agrupa as parecidas (normalização de caixa, acento, pontuação e palavras de ligação; iguais ou com metade das palavras em comum) e mostra "Perguntada N vezes", as mais repetidas primeiro. O dono escreve ou edita a resposta e aprova: vira um item ativo da base, que o assistente passa a usar, e as cópias do grupo somem. "Descartar" remove o grupo. O botão "IA sugere resposta" (só ao clicar; usa o perfil do negócio, sem preços nem dados de paciente) devolve um rascunho para editar; se o rascunho trouxer valor ou horário, é trocado por um aviso para usar o perfil e a agenda. Só o dono aprova, descarta e pede sugestão. O número de grupos pendentes aparece na lista de Início ("Responder N perguntas") e como contador na linha Assistente de Mais.
- **Simulador**: conversa de teste que não envia nada ao WhatsApp, com a indicação de qual informação o assistente usou.
  - Roda o mesmo caminho do turno real (pré-filtros, prompt, validação da saída; código em `packages/agent`), sem conversa, contato nem mensagem gravados: a conversa de teste vive só na tela. O que sai de cada resposta ("O que o assistente usou") vem das chamadas de ferramenta e da comparação da resposta com os dados cadastrados (serviço e preço, endereço, como chegar, base de conhecimento), nunca do que o modelo diz ter usado.
  - Ferramentas: consulta de horários roda de verdade, mas sem registrar ofertas; agendar, remarcar e cancelar não existem no simulador (a tela avisa); transferir e registrar dúvida só marcam o que aconteceria. A checagem de urgência por Jev (julgamento extra antes do modelo) não roda aqui; a lista de palavras sim.
  - Custo: usa o gateway de IA como a produção (em desenvolvimento, Groq grátis). O uso entra em `ai_usage` com `task` iniciada por `simulator:` e sem `turn_id`/`conversation_id`. Limite de 30 mensagens por hora por consultório (resposta 429); o limite fica em memória do processo da API (hipótese: uma instância).

### Meu consultório

`/mais/consultorio`, resumo com oito linhas, cada uma com o seu editor (M-04, H-38; texto com "cliente" e "negócio"):

- **Nome e apresentação** (`/negocio`): nome e o que faz; em "Mais opções", telefone, rede social, site, link de avaliação do Google e a mensagem de boas-vindas colada. "Feito" quando há nome e apresentação.
- **Serviços e preços** (`/servicos`): serviços com duração e valor (aviso quando a especialidade restringe divulgar preço) e uma linha "Pacotes" que abre a página dos pacotes (`/mais/consultorio/servicos/pacotes`: nome, sessões e valor exato; o formulário só abre em "Adicionar pacote"). Campos sem exemplo dentro (rodada 3: "4 sessões" e "800" pareciam valores já preenchidos). Resumo: "2 serviços, 1 pacote".
- **Horários** (`/horarios`): a semana, folgas e férias, e em "Mais opções" a hora do resumo da agenda de amanhã; com mais de um profissional, a troca de profissional no topo e "Serviços que atende". Resumo: "Ter a Qui, 7h–20h" (dias seguidos viram intervalo; da primeira hora à última).
- **Sua área** (`/area`, decisão do dono, 02/12/2026: "tudo o que tem no onboarding tem que estar no Meu consultório"): a área principal (os mesmos cartões do passo 1) e as outras áreas, marcadas ou escritas (H-68). Em **Nome e apresentação**, a linha "Buscar meus dados no site, Google ou Instagram" abre o mesmo pré-preenchimento do passo 2 (`/negocio/buscar`). CPF/CNPJ fica em Conta › Assinatura, o teste em Assistente › Testar, os recursos em Conta › Recursos e a autonomia em Assistente.
- **Endereço** (`/endereco`): endereços, o primeiro é o principal, com nome e como chegar.
- **Quem atende** (`/quem-atende`): profissionais; cada um com o link "Horários e serviços".
- **Pagamento e desmarcação** (`/pagamentos`): formas de pagamento em pílulas e prazo para desmarcar; em "Mais opções", a regra em palavras (a mensagem depois de uma falta passou para Recursos, H-56). Recebimento de sinal (módulo Pro, ainda por construir): Mercado Pago ou chave Pix, aqui.
- **WhatsApp** (`/whatsapp`): sem número conectado, as duas formas lado a lado (decisão do dono, 02/12/2026: "quero permitir o próprio usuário decidir... sabendo dos prós e contras"), cada uma num cartão com "O que é bom", "O que pesar" e o botão: **Oficial, pela Meta** (marcada "Recomendada") e **Por QR code** (o termo de risco continua obrigatório antes do QR; sem o gateway configurado, o cartão diz que ainda não está liberada). Com número conectado, só a forma em uso, com estado, número, trocar o número e a importação do histórico.
- **Endereço**: o CEP vem antes do endereço; com os 8 dígitos, o ViaCEP preenche rua, bairro e cidade (só o endereço do consultório sai para o ViaCEP), e o dono completa o número. Sem resposta ou CEP inexistente, escreve à mão.
- **Google Agenda** (`/google-agenda`, opcional): conectar, escolher a agenda, desconectar. Some quando a conexão não está disponível na conta.

- Redesenho de 26/11/2026: "Remover" saiu da lista (ficava ao lado de "Editar") e mora dentro do editor de cada item (serviço, endereço, profissional, pergunta), com confirmação. Horários: "Mesmo horário em vários dias" (marque os dias, das/às, "Usar este horário nos N dias marcados"), a frase "Como está agora" e a lista dia a dia dobrada em "Ajustar dia a dia". Resumos de Meu consultório, Assistente e Conta com "?" de ajuda.

### Conta

`/mais/conta`, resumo com Plano e uso, Assinatura e Avisos (resumo da semana e agenda de amanhã; o tema fica só em Mais › Aparência).

### Recursos

`/mais/conta/recursos` (H-51, decisão do dono de 26/11/2026). Só o dono vê a linha em Conta e a tela. Uma lista com um interruptor por recurso do catálogo ([01](01-produto-e-planos.md), "Recursos"), nome e uma frase em palavras simples. Recurso fora do plano aparece desligado e travado, com "Disponível no plano X"; sem botão de compra nem aviso repetido. Cada toque salva na hora. Abaixo do interruptor, quando o recurso tem o que configurar, um link leva à tela dele ("Sinal por Pix": chave e sinais; "Retomar quem não marcou" e "Pedir avaliação": "Configurar", que abre Mensagens automáticas). Decisão do dono de 30/11/2026 (H-56): é o único lugar que liga e desliga; as telas que configuram um recurso só mostram o estado e apontam para cá. Com "Saldo de pacotes" desligado, a ficha do cliente não mostra Pacotes e o Início não lista pacotes acabando; com "Dinheiro recuperado" desligado, Resultados não mostra o bloco nem o detalhe por semana.

Contrato da API (estável; o assistente de configuração também usa):

- `GET /api/features` → `{ plan, features: [{ feature, plan, included, enabled }] }`. `plan` de cada item é o plano mais baixo que o inclui; `included` diz se o plano do consultório o tem; `enabled` é o valor efetivo (nunca `true` fora do plano).
- `PUT /api/features` com `{ features: { <chave>: true | false } }` (uma ou mais chaves; só as enviadas mudam) → a mesma resposta do GET. Ligar recurso fora do plano: 422 `feature_not_in_plan`, nada salvo. Chave desconhecida ou corpo vazio: 400. Grava auditoria (`entity = features`).
- Ler é de todos da conta (as telas escondem o que está desligado); mudar é só do dono (permissão `features`): profissional e recepção recebem 403 no PUT.
- Rota de recurso desligado (por exemplo `/api/customers/:id/packages` sem "Saldo de pacotes") responde 403 `feature_off`.

### Sinal por Pix

- `/mais/conta/recursos/sinal` (H-52), aberto pelo link abaixo do interruptor "Sinal por Pix" em Recursos: chave Pix, nome de quem recebe, cidade, prazo de reserva, regra de devolução e o valor do sinal por serviço. Só o dono. Com o recurso desligado, um aviso leva a Recursos.
- `/sinais` ("Sinais para confirmar"), aberto pela notificação e pelo outro link em Recursos: um cartão por sinal pendente (cliente, serviço e horário, valor, "reservado até") com o botão "Recebi o Pix". Recepção também confirma (permissão de marcar agenda). Entradas (H-60), só com o recurso `pix_deposit` ligado e sinais pendentes: em Início › "Precisa de você", a linha "N sinais esperando você confirmar o Pix"; no topo da Agenda, a mesma frase como link. Sem sinal pendente, nenhuma das duas aparece. Sinal vencido que o paciente não pôde ser avisado chega como notificação "Sinal não pago, horário liberado" (abre a conversa).

### Plano e uso

- Plano atual, conversas usadas na franquia, previsão para o mês e o bloco "WhatsApp (Meta)": respostas grátis da Meta usadas no mês (ex.: "640 de 1.000"), mensagens com custo por categoria e custo estimado, `GET /api/usage/meta`. Texto: "Estimativa da Meta no seu cartão: R$ X". A Meta cobra no cartão do cliente; não entra na nossa fatura.
- Teto de excedente, troca de plano, faturas, cancelamento.

### Equipe

- Só o dono vê a linha e a tela (Mais > Equipe). A recepção e o profissional não veem.
- **Convidar**: e-mail e função (Recepção ou Profissional). É o convite de organização do Better Auth (`invite-member`), com as permissões de `apps/api/src/auth/access.ts`: só o dono convida, cancela convite, muda função e remove. O e-mail sai pelo remetente de e-mail do sistema (Resend em produção; em desenvolvimento vai para o log, sem o conteúdo).
- **Lista**: convites pendentes (aguardando resposta ou vencido) com "Reenviar" (mesmo convite, novo e-mail) e "Cancelar convite"; quem já está na equipe, com a função (troca entre Recepção e Profissional) e "Remover". O dono não se remove nem muda a própria função.
- **Aceitar** (`/convite-equipe/:id`, o link do e-mail): a página lê o convite (`GET /api/team-invites/:id`: consultório, e-mail, função, estado) e, sem sessão, oferece criar a conta com o e-mail convidado (Google ou e-mail e senha; o convite pendente libera o cadastro, H-37) ou entrar (`/entrar?next=`). Com sessão, "Aceitar convite" entra na equipe e abre o Início. Se a conta logada tem outro e-mail, a página avisa e oferece trocar de conta. Convite aceito, cancelado, recusado ou vencido mostra o motivo.
- A lista de Início mostra "Convidar a secretária" até haver mais alguém na equipe ou um convite pendente.

### Onboarding

O convite (`/convite/:token`) confere o link (página amigável se inválido, vencido, usado ou cancelado) e leva à criação da conta (Google ou e-mail); `/criar-conta` sem convite explica que o acesso é por convite e aponta para a lista de espera. Depois, os seis passos de [09](09-site-aquisicao-suporte.md) como um **assistente de configuração de verdade** (decisão do dono, 26/11/2026): uma pergunta por tela, "Passo X de N" com barra no topo, sem a lista de passos ao lado, botões grandes, "Voltar" e, onde dá para deixar para depois, "Pular por agora" (onde seus clientes acham você, WhatsApp, teste). O primeiro passo do servidor vira três telas: "Qual é a sua área?", "Onde seus pacientes acham você?" (pré-preenchimento com revisão; salvar a revisão já avança) e "Qual é o seu CPF ou CNPJ?". Depois: WhatsApp, serviços e pacotes, horários (o próprio botão confirma e avança; o Google Agenda ficou em Meu consultório), teste com seus dados e ativação (com instalar e notificações; no iPhone, os três toques de "Adicionar à Tela de Início" desenhados; nos outros aparelhos, dobrados em "Usa iPhone? Veja como"). No topo de cada tela, "Sair e continuar depois" (volta ao Início) e o "?" de ajuda; no celular, a barra de baixo some durante a configuração. "Continuar" nunca fica cinza: tocado antes da hora, diz o que falta ("Escolha a sua área acima para continuar."). Rodada 3 (dono, 26/11/2026: "bem orientado, passo a passo"): cada tela traz a pergunta, o que fazer e, à parte, "Por que perguntamos isso:" numa linha; os valores sugeridos já vêm preenchidos (exemplos de serviços da área, segunda a sexta das 9h às 18h, aprovar antes de enviar). Depois de ligar o assistente, o último passo, "Teste agora: mande um alô", mostra o número e espera: quando uma mensagem chega (eventos do painel, e uma consulta a cada 4 s como reserva) aparece "Chegou!" com quem mandou, o texto e o que o assistente fez, e "Abrir a conversa". Não salva nada e não tem "Voltar". No fim, "Pronto! Veja como ficou": o resumo de cada resposta (área, WhatsApp, serviços, horários, quanto o assistente faz sozinho), cada linha abrindo a página que muda, e o único botão "Ver as conversas". Entre o teste e a ativação há a tela "Quais funções você quer?" (decisão do dono, 30/11/2026): a mesma lista de interruptores e as mesmas frases de Conta › Recursos (`GET/PUT /api/features`, mesmo componente), sem os links de configurar; recurso fora do plano aparece desligado com "Disponível no plano X". Tem "Pular por agora", só o dono escolhe (os outros veem "Só o dono da conta escolhe as funções") e é só da tela: não é um passo do servidor (não entra em `STEP_ORDER`, no funil nem muda quem já está no meio da configuração), então quem recarrega a página depois do teste volta direto à ativação e acha a lista em Conta › Recursos. A mensagem de boas-vindas colada saiu do passo do WhatsApp e mora em Meu consultório › Nome e apresentação › Mais opções. Depois da ativação, a lista "Para deixar o assistente ainda melhor" fica no Início até ser cumprida. Enquanto a configuração está aberta, o cartão e a faixa "Primeiros passos · X de N" somem, para não haver duas contagens. O botão de ativar fica desligado até o WhatsApp conectar.

### Operador (interno)

Fora da navegação do cliente, em endereço e autenticação próprios: convites (H-37: "Novo convite" com nome do consultório e e-mail opcional, o link aparece uma vez para copiar e, com e-mail, vai também por e-mail ao criar e ao gerar novo link; lista com estado aguardando, usado, vencido ou cancelado; gerar novo link, que invalida o anterior, e cancelar), clientes, custos, falhas, acesso assistido com motivo e prazo, e o painel "Gasto dos clientes na Meta no mês" (apoio; não é custo nosso): totais de todos os clientes (respostas, mensagens com custo, custo estimado) e os cinco clientes de maior custo, `GET /api/operator/meta-usage`. Só contagens e nomes de clientes, sem conteúdo nem dados de paciente.

## Tempo real

- Inbox e conversa atualizam por SSE, sem recarregar.
- Reconexão automática com aviso discreto de "reconectando".
- Rascunho digitado não se perde ao chegar mensagem nova.
- Ação feita offline é recusada com mensagem clara, nunca enfileirada em silêncio: uma resposta atrasada a paciente é pior que uma não enviada.

## Notificações

| Evento | Push | No painel |
|---|---|---|
| Paciente pede humano ou caso de urgência | Sim, imediato | Sim |
| Rascunho aguardando aprovação | Sim, agrupado | Sim |
| Conexão caiu ou integração expirou | Sim | Faixa de alerta |
| Agendamento novo, remarcado ou cancelado | Configurável | Sim |
| Franquia a 80% e a 100% | Sim | Faixa de alerta |
| Agenda de amanhã | Sim, no horário configurado | Não |
| Resumo da semana (H-41) | Sim, segunda às 8h, e e-mail ao dono; desliga em Conta › Avisos | Não |

## Processo de design

1. E-08 define a direção com a skill `impeccable` e grava `DESIGN.md`, com referências reais por tela anexadas (fontes em [../plan/IMPLEMENTACAO.md](../plan/IMPLEMENTACAO.md)).
2. Cada etapa de tela (E-16, E-17, E-23, E-24, S-01) começa lendo `DESIGN.md` e este arquivo, e termina com uma revisão pela `impeccable` e verificação em 360 px e em 1280 px.
3. Componentes de base acessíveis e sem estilo pronto; tokens próprios. Biblioteca de seções prontas não entra no painel.
4. A primeira versão de cada tela é mostrada ao dono do produto antes de seguir para a próxima.


Rodada 5 (30/11/2026, crítica do `impeccable`, 29/40): no celular, com resposta para aprovar, o campo de resposta fica recolhido em "Responder do meu jeito" (ao abrir, diz que enviar assume a conversa) e o aviso de motivo e a barra de controle ficam compactos; o botão de enviar empilha em largura total abaixo do campo no celular. O nome da área de ajustes é **Mais** nos dois layouts, e toda página de ajuste, editor e a configuração inicial trazem a mesma volta no topo ("‹ Mais", "‹ pai", "‹ Sair e continuar depois"). O estado de um atendimento é o mesmo em Agenda, Clientes e Início (`appointmentStateLabel`: passado sem marca diz "Já passou", e os botões ao lado perguntam; rodada de 30/11, crítica 4). Resultados tem esqueleto de números e uma linha explicando por que agendamentos podem passar conversas. Linhas de resumo sem situação dizem "Abrir" (ou "Testar"); "Feito" só aparece enquanto algo falta. "Entendi" dispensa as dicas de todas as telas. A ficha do cliente mostra o próximo atendimento e a dobra se chama "Como chegou e que mensagens aceita". A terceira cor (violeta) saiu: rascunho e selo "Resposta para aprovar" são neutros; o cartão do primeiro atendimento usa `--ok`, não jade.

### Rodada de 30/11/2026 (crítica 3 do painel)

- Conversa com passagem ao profissional: o aviso do topo traz "Ligar para o paciente" (`tel:`; botão cheio em urgência); o selo do cabeçalho some quando há aviso ou resposta a aprovar (ela já aparece no cartão). No celular a barra de baixo some dentro de uma conversa. No computador, sem conversa aberta, a primeira que precisa do profissional abre sozinha.
- Início: "Mais N esperam você" usa a mesma contagem da seção "Outras coisas esperando você", que abre sozinha quando tem conversas; "Hoje" lista também os atendimentos já passados sem marca, como a Agenda. Agenda: "Todos compareceram" por dia com 2 ou mais por marcar.
- Aparência também na lista de Mais (celular); um botão de tema de 44 px. Anel de foco em opacidade total. Esqueletos usam `--skeleton`, mais visível que `--surface-2`.

### Rodada de 30/11/2026 (crítica 4 do painel, 29/40)

- Aviso de urgência na conversa: "O assistente já mandou o paciente ligar para o SAMU (192) ou ir ao pronto-socorro." Só aparece com o motivo `safety`, que o worker grava depois de a mensagem fixa de emergência ter saído (mesma transação; se o envio falha, não há motivo `safety`). No pedido de humano, a resposta é do modelo e nada garante o texto: o aviso diz "Leia abaixo o que o assistente respondeu."
- Atendimento passado sem marca diz só "Já passou" (Agenda, Clientes, Hoje no Início): a pergunta fica nos botões "Compareceu/Faltou" ao lado ou em "Veio ou faltou?". O cartão do primeiro atendimento fica acima de "Veio ou faltou?", com título próprio. "Todos compareceram" pergunta antes ("Marcar os N atendimentos como 'Compareceu'?").
- Ao abrir o app, a navegação real (nomes e ícones, item da rota em destaque) e o esqueleto da própria tela; a sessão e o consultório são pedidos ao mesmo tempo, e a linha do nome do consultório fica reservada.
- Clientes: uma linha de pílulas (Todos, Agendado, Não agendou); "Mais filtros", ao lado da busca, abre as outras etapas e as etiquetas. O que cada etapa quer dizer foi para a ajuda ("?"); a frase da etapa escolhida continua sob as pílulas. Pílulas de Conversas, Clientes e Resultados cabem numa linha a 360 px (contagem como número discreto, "Para você 2"; período "90 dias").
- Resultados no celular: a aba Mais fica ativa e a volta é "‹ Mais".
- Linhas de resumo: "Editar" quando abrem um editor (ou "Configurar" enquanto falta), "Abrir" (ou "Testar") só nas que levam a uma página (Conta: Plano e uso, Assinatura, Indique e ganhe). Conta › Avisos ficou só com os avisos; o tema mora em Mais › Aparência.
- "Responder do meu jeito" é um botão secundário; no celular, o "Enviar" do rascunho ocupa a linha e Editar e Descartar dividem a de baixo. Botão principal desligado fica mais claro que qualquer botão ativo. "Plano Essencial" com o nome do plano como no catálogo.

Rodada 6 (30/11/2026, crítica do `impeccable` depois do redesenho "sala de espera clara", 28/40):

- Um nome, um número: o cartão "Conversas no mês" do Início conta o mesmo que "Conversas" em Resultados (pessoas que escreveram no mês) e abre Resultados.
- Anel de Resultados: "Só com o assistente" e "Passadas para você" seguem a métrica 5 da spec 11 (urgência, pedido de passar, assumir, resposta sua ou rascunho aprovado). "Faltaram" fica em tinta hachurada, não em vermelho: vermelho é só urgência.
- Anel do dia no Início: o círculo é o expediente (do primeiro atendimento ao fim do último), um ponto por atendimento (cheio quando já começou), o arco até agora com um traço no "agora", e no meio a hora do próximo ("Fim do dia" quando todos começaram; "Livre" sem ninguém).
- Início no celular termina em "Hoje": "Situação do atendimento" (com a sugestão dobrada nela, numa linha) e "Ver como foi o mês" ficam só no computador; o primeiro atendimento do assistente vira um aviso que aparece uma vez e já fica marcado como visto.
- Conversa: "Assumir" / "Devolver ao assistente" sobe para o topo, ao lado do nome; a frase de quem responde fica sob o nome no computador (no celular, só para leitor de tela).
- Ficha do cliente: resumo com próximo atendimento, quantas vezes veio e faltou, mensagens da conversa e a última, e como chegou ("Veio pelo site", "Veio por indicação", "Cadastrado por você").
- Mais: as descrições quebram em até duas linhas. Entrar: o botão diz "Entrando…" com o indicador. O contador de Conversas guarda o último valor enquanto a lista carrega. Situação na lateral recolhida: forma além da cor (ponto cheio, anel vazio, losango para problema) e o texto no `title`. Aspas tipográficas nos textos. No escuro, o botão do cartão de urgência é vermelho cheio. Resposta 429 (muitas chamadas) espera e tenta de novo, com pausas crescentes, nas chamadas da API e nas de login e consultório.
