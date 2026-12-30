# Modelos prontos no chat de configuração (H-291)

Desenho aprovado pelo dono em 29/12/2026.

**Por quê:** quem usa o chat não sabe o que pode pedir nem como escrever. "O que posso pedir" só trazia frases para completar; cada uma gasta uma das 200 mensagens, e a IA pode entender errado.

**O quê:** um menu por assunto com modelos prontos. A pessoa escolhe, preenche poucos campos (listas com o que ela tem, valor com máscara, data, chaves) e recebe o mesmo cartão "Antes e Depois". Nada muda sem "Aplicar".

**Fora:** tirar o texto livre ou a voz; mudar regra de plano; enviar algo sem o cartão.

## Caminhos considerados

1. **O modelo monta a mudança e vai direto ao cartão, sem IA (escolhido).** Não gasta mensagem nem interpreta errado. Custa duas rotas novas.
2. O modelo monta a frase e manda para a IA. Menos código, mas gasta mensagem e pode errar.
3. Só abrir as telas de sempre. É o que o piloto achou complicado.

## Como funciona

- `GET /api/config-by-text/options`: o que os campos mostram, lido do mesmo estado da conta que o chat usa. Traz só o nome de quem tem atendimento sem marcação, conversa ou cobrança em aberto; nunca texto de mensagem. A lista de clientes não vai aqui: o painel lê `GET /api/customers/returning` só nos modelos que perguntam por uma pessoa.
- `POST /api/config-by-text/preview`: recebe mudanças tipadas (`changeSchema`), recusa alvo inexistente e texto inválido, tira o que não muda nada e devolve o cartão. Não grava e não chama IA. `POST /apply` segue igual.
- No painel, um modelo é dado (campos e a função que monta as mudanças), e um formulário só desenha todos.
- O menu aparece em blocos na conversa vazia e, depois, pelo botão do campo, no lugar do campo. Tem busca. "Mudar pelo chat", numa tela com modelos, abre o menu no assunto.

## Etapas

- [x] **1.** Servidor (opções e prévia), menu, busca, formulário. Modelos de mensagens automáticas, serviços e preços, horários e folgas. Os outros assuntos entram no menu com as frases atuais.
- [x] **2.** Agenda, clientes, conversas, cobranças e pacotes, jeito de atender, dados do consultório. Campos novos: pessoa (busca por nome ou número), telefone e horário livre (a mesma lista do formulário de marcar). O que é só pergunta ("Quem vem hoje?", "Como foi o mês?") continua com frase.

## Casos que precisam funcionar

- Nada mudou no formulário: avisa, sem cartão vazio.
- Serviço apagado com o formulário aberto: recusa e explica.
- Fim antes do começo, ou pausa pela metade: explica antes de enviar.
- Dia com três ou mais períodos: o cartão mostra o "Antes" completo.
- Mais de um profissional: o formulário pergunta de quem é. Com um só, a pergunta não aparece.
- Pessoa de outro consultório, atendimento, conversa ou cobrança que não existe mais: recusa e explica.
- Horário ocupado depois do cartão: "Aplicar" recusa, como no chat.
- Recurso desligado (saldo de pacotes, etiquetas) ou recebimentos sem aprovação: o modelo diz o que falta no lugar do formulário.
- Outro dia ou outro serviço escolhido: o horário marcado antes é esquecido.
