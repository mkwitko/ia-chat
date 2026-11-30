# Marca — Consultório Aberto

Definida em 24/11/2026 com a skill `founder-brand`. O dono escolheu o nome entre dez candidatos. Posicionamento, público e concorrentes vêm de `docs/spec/01-produto-e-planos.md` e `docs/research/04-concorrentes-ui-free-tiers.md`.

## Nome

**Consultório Aberto.** Diz o que o produto faz: o consultório continua atendendo quando o profissional está com um paciente, à noite e no fim de semana. Em voz alta é claro e não precisa ser soletrado. No ícone do app, vira o monograma "CA" ou a porta aberta (ver logo).

Risco: nome descritivo é marca mais fraca de registrar sozinho. O registro mais provável é como marca mista (nome + logo).

### Checagens

| Item | Situação em 24/11/2026 | Quem conclui |
|---|---|---|
| consultorioaberto.com.br | Livre (RDAP do Registro.br) | Dono registra |
| consultorioaberto.com | Livre (RDAP da Verisign) | Dono registra |
| consultorioaberto.app | Livre (RDAP do Google Registry) | Opcional |
| Marca no INPI | Não verificado. Buscar em https://busca.inpi.gov.br/pePI/ nas classes 42 (software como serviço), 9 (software) e 35 (atendimento e secretariado) | Advogado de marcas |
| Instagram, TikTok, YouTube, X | Não verificado: as redes bloqueiam consulta automática. Procurar @consultorioaberto e variações | Dono |
| Confusão com concorrente | Nenhum concorrente da pesquisa 04 usa nome parecido (Cloudia, Clinia, Clinicorp, Zaia, Doctoralia, Simples Dental e outros) | Feito |

Só fiz buscas públicas. Isto não é parecer jurídico, e nada está registrado até o dono registrar.

Descartados por domínio ocupado: Balcão, Sala de Espera, Retorno, Clara, Lia, Atendo, Agende, Recepta. Alternativas guardadas: Campainha (campainhaapp.com.br), Prontinho (prontinhoapp.com.br), Acolhida (acolhidaapp.com.br).

## Promessa

**Seu paciente é respondido na hora, e você continua no controle.**

## Slogan (três opções)

1. Seu consultório atende mesmo quando você está atendendo.
2. A recepção que não fecha.
3. Paciente respondido, agenda em dia, você no controle.

## Voz

| Adjetivo | Faça | Não faça |
|---|---|---|
| Direto | Frases curtas, a ação primeiro: "Você assumiu a conversa." | Rodeios, jargão de software: "Handoff realizado com sucesso." |
| Acolhedor | Falar como uma boa recepcionista: "Sinto muito pela dor. O Dr. Rafael avalia isso na consulta." | Frieza burocrática, ou intimidade forçada com emoji e diminutivo em excesso |
| Seguro | Dizer o que acontece e o que fazer: "Não conseguimos falar com o Google. Tente de novo em alguns minutos." | Prometer resultado ou esconder erro: "Tudo certo!" quando não está |

Antes e depois de uma frase de venda:

- Antes: "Assistente de IA no WhatsApp para profissionais de saúde autônomos."
- Depois: "Seu paciente respondido no WhatsApp em segundos, mesmo durante a sessão."

## Cores

Decisão do dono em 25/11/2026: o azul-petróleo sai; a marca passa a ser **grafite com uma cor de assinatura, o jade**. A tabela abaixo vale para o site público e para o símbolo. O painel ganhou identidade própria em 30/11/2026 (pedra quente, jade = assistente, sol = você, vermelho = urgência), com os tokens no `DESIGN.md`.

| Cor | Hex (claro / escuro) | Função | Contraste |
|---|---|---|---|
| Tinta | `#111214` / `#F2F2F3` | Texto, ação principal, símbolo | 18,7:1 sobre branco / 17,8:1 sobre o fundo escuro |
| Grafite | `#63636B` / `#A1A1AA` | Texto secundário | 5,9:1 sobre branco / 7,2:1 sobre a superfície escura |
| Jade | `#00A389` / `#2BC9A8` | Assinatura: só onde o assistente está | traço e barra (3,2:1 sobre branco); texto em jade usa `#007A66` (5,3:1) |
| Laranja-atenção | `#B54708` / `#F5A05A` | "Precisa de você", pendências | 4,9:1 sobre o fundo de atenção / 9,5:1 no escuro |

O jade não é o verde do WhatsApp (`#25D366`): é mais azulado e mais escuro, e nunca vira fundo grande, para não ser confundido com o próprio WhatsApp. O lilás de aprovação, o verde de confirmado e o vermelho de urgência são cores de estado do painel, não de marca.

## Tipografia

- **Painel:** Geist (SIL Open Font License, auto-hospedada), com algarismos tabulares, conforme `DESIGN.md`. Sem licença a comprar.
- **Site:** Geist, como o painel (migrado em 25/11/2026).
- **Logo:** Figtree era a proposta (Google Fonts, licença SIL Open Font License), em peso 700 para o nome; revisar com o designer do logo.

## Brief do logo

- **O que diz:** porta aberta e atendimento. Ideia principal: uma porta entreaberta cujo vão forma um balão de conversa. Alternativa: monograma "CA" com o "A" desenhado como uma porta.
- **Onde precisa funcionar:** ícone do app a 32 px e a 512 px, favicon, foto de perfil redonda (WhatsApp e Instagram), cabeçalho do site, fatura em PDF, em uma cor só.
- **Evitar:** cruz médica, estetoscópio, coração com batimento (clínico demais, e o produto não é clínico); robô e faísca de "IA"; verde do WhatsApp; gradiente.
- **Entrega:** versão horizontal (símbolo + nome), símbolo sozinho e versão em uma cor. Conceitos gerados por ferramenta de imagem são conceitos, não logo final; o logo final passa por um designer.

## Os cinco primeiros pontos de contato

O paciente não vê a marca: o assistente fala no WhatsApp do profissional, com o nome que ele escolher. A marca aparece para o **profissional**.

1. **Página inicial (site, S-01):** a promessa e o slogan 1 no topo, a conversa de exemplo ao lado e o botão "Quero testar no meu consultório". Sem foto de banco de imagem de médico sorrindo.
2. **Onboarding:** "Vamos deixar seu consultório aberto." O passo do simulador vem antes de conectar o WhatsApp, para ele ver funcionando antes de arriscar.
3. **Confirmação para o profissional:** "Prontinho: a Joana marcou avaliação para quinta, 07/01, às 15:00." Notificação curta, com o nome do paciente e o horário.
4. **Primeiro post em rede social:** uma conversa real anonimizada, mostrando a resposta às 21:47 e o agendamento feito, com o texto "Enquanto você dormia, o consultório estava aberto."
5. **Resposta à primeira reclamação:** reconhecer o que houve, dizer o que foi feito e o que muda, assinado por uma pessoa. Exemplo: "Você tem razão: o assistente ofereceu um horário que estava bloqueado. Já corrigimos a sincronização com a sua agenda e revisamos as suas conversas de hoje. Qualquer coisa, falo direto com você. — Mauricio"

Próximos passos sugeridos pela skill: `/founder-ops` e `/founder-launch`.
