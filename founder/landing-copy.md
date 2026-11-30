# Landing: deck de texto (30/11/2026)

Texto final da página inicial de `apps/site`, seção por seção, para quem implementa. Substitui as mensagens de `landing-brief.md` (que continua valendo para regras de prova e visual). Voz: `brand.md`, "Voz da landing". Preços: `pricing.md` e `packages/core/src/plans.ts`.

Regras de implementação:
- Título de seção: até 8 palavras. Apoio: até 15. Cartão: título de 2 a 4 palavras + 1 linha.
- "Em breve" é um selo visível no cartão, não nota de rodapé.
- Itens marcados **[CONFIRMAR]** dependem do dono (lista no fim). Não publicar sem a resposta.
- Nada de depoimento, número de clientes, logotipo ou porcentagem.

---

## 1. Navegação

- Marca: **Consultório Aberto**
- Links: **Recursos** · **Planos** · **Perguntas** · **Ajuda**
- Link de texto: **Entrar** → `https://app.consultorioaberto.com.br`
- Botão: **Pedir convite**

Mobile: marca, "Entrar" e o botão visíveis; o resto no menu.

## 2. Topo

- **Título (7 palavras):** Seu WhatsApp atende. Você cuida do paciente.
- **Apoio (14 palavras):** Responde, marca e lembra no seu Google Agenda. A qualquer hora, no mesmo número.
- **Botão principal:** Pedir convite
- **Botão secundário:** Ver planos
- **Linha abaixo:** WhatsApp oficial · Mesmo número · Sem fidelidade

### Conversa do topo (vertical, estilo WhatsApp no celular)

Moldura de celular, rolagem vertical. Cabeçalho do chat: **Consultório** · "online". Visto do lado do consultório: paciente à **esquerda**, assistente à **direita**. Bolhas do assistente na cor de assinatura (jade, `DESIGN.md`). As mensagens entram uma a uma (respeitar `prefers-reduced-motion`).

| Hora | Quem | Mensagem |
|---|---|---|
| 21:14 | Paciente (Marina) | Oi! Quanto custa a primeira consulta? |
| 21:14 | Assistente | Oi, Marina! A primeira consulta (quiropraxia ou acupuntura) dura 60 min e custa R$ 250,00. |
| 21:15 | Paciente | Tem horário na quinta? |
| 21:15 | Assistente | Quinta tenho 9:00 ou 16:00. Qual prefere? |
| 21:15 | Paciente | 16h, por favor |
| 21:15 | Assistente | Marcado: quinta, 16:00 às 17:00. Te lembro um dia antes e 2 horas antes. |

Cartão que surge abaixo da última bolha (fora do chat, como notificação):
- **Google Agenda** · qui., 16:00–17:00 · Primeira consulta · Marina

Rótulo sob o celular (texto pequeno): **Serviço e preço reais do consultório piloto. Conversa ilustrativa.**

Notas: Marina é fictícia. Quinta 16:00 cai no horário real do piloto (terça a quinta, 7h às 20h). A mensagem às 21:14 mostra o atendimento fora do horário sem precisar dizer.

## 3. Faixa de prova rápida (3 itens, logo abaixo do topo)

- **Responde às 21h** · e no fim de semana
- **Marca no Google Agenda** · sem você digitar
- **Lembra o paciente** · 1 dia e 2 horas antes

## 4. Recursos

- **Título:** Tudo o que a recepção faz.
- **Apoio:** Disponível hoje, e o que chega em breve.

### Hoje

| Cartão | Linha |
|---|---|
| Responde a qualquer hora | Inclusive às 21h e no fim de semana. |
| Marca no Google Agenda | Marca, remarca e cancela nos seus horários livres. |
| Lembretes automáticos | Um dia antes e duas horas antes. |
| Entende áudio | O paciente fala; o assistente entende e responde. |
| Chama você | Aviso no celular quando a conversa precisa de você. |
| Aprove antes de enviar | Ou deixe automático. Você escolhe. |
| Assuma com um toque | Você entra na conversa; o assistente para ali. |
| Simulador | Teste com seus serviços antes de ligar. |
| Lista de espera | Alguém desmarcou? A vaga é oferecida na hora. |
| Saldo de pacotes | Cada sessão descontada do pacote do paciente. |
| Histórico importado | Suas conversas antigas entram junto. |
| Resultados | Respostas fora do horário e agendamentos do mês. |
| Dinheiro recuperado | Quanto voltou de horários desmarcados. |
| Indicação | Indique um colega e ganhe. **[CONFIRMAR benefício]** |

### Em breve (selo "Em breve" em cada cartão)

| Cartão | Linha |
|---|---|
| Sinal por Pix | Código copia e cola enviado na conversa. |
| Lê o comprovante | O paciente manda a foto; o sinal é conferido. |
| Lê documentos | Nome, CPF e nascimento a partir da foto. |
| Lê pedidos de exame | Resumo só para você. Ligado só se você quiser. |
| Recursos por plano | Ligue e desligue cada recurso no painel. |
| Equipe e vários profissionais | Uma agenda por profissional, no plano Clínica. |

## 5. Como funciona (3 passos)

- **Título:** Pronto para atender em poucos dias.
- **Apoio:** Fácil de usar. A configuração é por nossa conta.

1. **Conecte seu WhatsApp.** Mesmo número. Você segue no app.
2. **Mande um áudio.** Serviços, preços e horários. Nós configuramos.
3. **Confira e ligue.** Teste no simulador. O assistente começa a atender.

Linha abaixo: **Implantação pronta em até 7 dias úteis.** [CONFIRMAR prazo]

## 6. Você no controle

- **Título:** Você decide o que sai.
- **Apoio:** Aprove cada resposta, ou deixe automático. Muda quando quiser.

Quatro ações (ícone + palavra + linha):
- **Enviar** · Está certa? Sai como está.
- **Editar** · Ajuste e envie do seu jeito.
- **Descartar** · Não sai nada.
- **Assumir** · Você entra; o assistente para.

Rótulo sob a captura: **Tela real do painel, com dados fictícios.**

## 7. Não inventa

- **Título:** Preço e horário vêm do seu cadastro.
- **Apoio:** Nunca da cabeça da IA.

Três linhas curtas:
- **Não sabe?** Chama você.
- **Saúde?** Não orienta. Em urgência, indica o SAMU 192 e avisa você.
- **"É uma pessoa?"** Diz que é o assistente virtual do consultório.

## 8. Privacidade (faixa curta)

- **Título:** Os dados dos seus pacientes são seus.
- **Apoio:** A queixa fica só na conversa. Nada é usado para treinar IA.
- Links: Política de Privacidade · Contrato de Operador (LGPD)

## 9. Planos

- **Título:** Escolha seu plano.
- **Apoio:** Preço aberto. Implantação única de R$ 497. Sem fidelidade.

Agenda em destaque com o selo **Recomendado** (não "mais escolhido": não há dado). Mobile: um cartão por plano, Agenda primeiro aberto.

| | Essencial | Agenda | Pro | Clínica |
|---|---|---|---|---|
| Preço | **R$ 197**/mês | **R$ 297**/mês | **R$ 497**/mês | **R$ 697**/mês |
| Para quem | Quem quer só responder | Quem trabalha com hora marcada | Quem quer automatizar mais | Equipe com 2 ou mais profissionais |
| Conversas/mês | 300 | 500 | 1.000 | 1.000 + 250 por profissional extra |
| Profissionais | 1 | 1 | 1 | 2 incluídos · +R$ 147/mês cada |
| Inclui | Responde a qualquer hora · Entende áudio · Chama você · Aprovar antes de enviar · Simulador · Resultados | Tudo do Essencial · Google Agenda · Lembretes · Lista de espera · Saldo de pacotes · Dinheiro recuperado · Sinal por Pix e leitura do comprovante (em breve) | Tudo do Agenda · Leitura de documentos (em breve) · Resumo de pedido de exame (em breve) · Confirmação automática do sinal (em breve) | Tudo do Pro · Vários profissionais e agendas (em breve) · Equipe e permissões (em breve) |
| Botão | Pedir convite | Pedir convite | Em breve (desabilitado ou "Avise-me") | Em breve (desabilitado ou "Avise-me") |

Faixa sob a tabela:
- **Implantação: R$ 497, uma vez.** Configuração feita por nós, histórico importado, simulador conferido com você.
- **Excedente:** R$ 0,40 por conversa (Essencial e Agenda) · R$ 0,35 (Pro e Clínica). Aviso aos 80%. Você define um teto.
- **Meta à parte:** cerca de R$ 55 num mês de 400 conversas, pago direto à Meta no seu cartão. [Calcule o seu mês →](/calculadora)

Opcional, só se o dono aprovar: **Pronto em 7 dias úteis, ou devolvemos a implantação.** [CONFIRMAR garantia]

## 10. Perguntas

- **O paciente fala com um robô?** Com o assistente do consultório. Se perguntarem, ele diz que é virtual.
- **Preciso trocar de número?** Não. Você continua no app do WhatsApp Business.
- **É difícil de usar?** Não. Nós configuramos; você aprova pelo celular.
- **Tem teste grátis?** Não. Antes de pagar, você vê o simulador com os seus serviços.
- **O que a implantação inclui?** Configuração por áudio, histórico importado e simulador conferido com você.
- **Quem paga a Meta?** Você, direto à Meta. Cerca de R$ 55 em 400 conversas.
- **E se eu quiser parar?** Cancela no painel, sem multa. Usa até o fim do mês pago.
- **E numa urgência?** Indica o SAMU 192 e avisa você na hora.

Link: Mais respostas na Central de ajuda.

## 11. Quem faz

- **Título:** Quem configura é quem constrói.
- **Apoio:** Atendemos poucos consultórios por semana, para configurar com cuidado.
- Nome: **Mauricio de Oliveira Kwitko** · Fundador · contato@ (e-mail atual do site)

## 12. Chamada final

- **Título:** Peça seu convite.
- **Apoio:** Mostramos o assistente com os seus serviços antes de você pagar.
- Campos: E-mail · Nome (opcional) · Especialidade (opcional)
- Botão: **Pedir convite**
- Depois de enviar: **Pedido recebido.** Confirmação no seu e-mail.

## 13. Rodapé

- **Consultório Aberto** · Recepção no WhatsApp para profissionais de saúde.
- Links: Planos · Calculadora · Ajuda · Status · **Entrar**
- Legais: Termos de Uso · Política de Privacidade · Contrato de Operador · Suboperadores · Aviso de Privacidade ao Paciente
- Linha: Não prometemos resultado clínico nem aumento de faturamento.

---

## O que sai da página atual

- O bloco do "dia de exemplo" (linha do tempo horizontal) e a frase "A mensagem chega enquanto você está com um paciente...".
- "Pronto sem você aprender sistema." → "Fácil de usar. A configuração é por nossa conta."
- "Nos primeiros dias, cada resposta espera o seu toque." → "Aprove cada resposta, ou deixe automático."
- Selos "14 dias grátis" e "sem taxa de implantação" (página inteira, /precos e FAQ).
- A conta de preço só com dois planos.

## Afirmações que precisam do dono antes de publicar

1. **Prazo da implantação "até 7 dias úteis"**: é meta, não medida. Confirmar ou trocar por "em poucos dias".
2. **Garantia da implantação** (devolver os R$ 497 se não estiver atendendo no prazo): só publicar se o dono aprovar.
3. **Em qual plano ficam lista de espera, saldo de pacotes e dinheiro recuperado.** A spec 01 põe lista de espera no Pro; o deck põe no Agenda porque já existem e o Pro não está à venda. Confirmar e atualizar `docs/spec/01`.
4. **Benefício da indicação** (valor e regra).
5. **Histórico importado**: confirmar que a importação (coexistência) está pronta para todo cliente e entra na implantação.
6. **"Nada é usado para treinar IA"**: confirmar nos contratos dos provedores (já está na página atual; manter só se os termos dos suboperadores sustentam).
7. **Relatório "dinheiro recuperado"**: confirmar que está em produção, não só no código.
8. **Leitura de comprovante no Agenda** (spec 01 diz Agenda; marcado "em breve" até sair).
9. **Termos de uso**: hoje falam em teste de 14 dias e sem implantação. Atualizar antes de publicar a página.
10. **Pro e Clínica**: botão "Em breve" ou "Avise-me" (lista de interesse). Decidir qual.
