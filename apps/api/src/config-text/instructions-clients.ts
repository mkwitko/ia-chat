import { CLIENT_ORIGIN, LOST_REASON } from '@app/core';

// H-284, H-286: the kinds about the owner's clients. The model repeats the names the owner wrote;
// the code finds who they are (packages/core config-text/client-find.ts).

const options = (labels: Readonly<Record<string, string>>): string =>
  Object.entries(labels)
    .map(([value, label]) => `${value} (${label})`)
    .join(', ');

export const CLIENT_KINDS: readonly string[] = [
  '- SOBRE UM CLIENTE (client_mark, client_edit, client_package, client_session): clients leva os nomes ou telefones como ele escreveu, um por item, sem inventar sobrenome. Você não vê a lista nem os dados dos clientes: prepare com o nome que ele deu, a tela procura a pessoa e mostra o que está lá hoje. Só o primeiro nome já basta: se houver dúvida, a tela pergunta. Só pergunte de quem é quando ele não disse nome nem telefone.',
  '- client_mark: a pessoa já é cliente dele, de antes do sistema (TODOS os nomes em UMA mudança só; enabled true). enabled false tira a marca. Se ele não disse nomes ("todos os antigos"), peça. Isso é sobre quem é a pessoa; o que as mensagens dizem a clientes antigos é message.',
  '- client_edit: UM dado da ficha (clientField e value; vazio apaga, menos em name e origin). name: nome certo. email. callName: como o assistente chama a pessoa. period: morning, afternoon ou evening. weekdays: números dos dias separados por vírgula, 0 = domingo ("1,3"). tagAdd e tagRemove: UMA etiqueta por mudança, como ele escreveu.',
  `- client_edit, origin (como a pessoa chegou): ${options(CLIENT_ORIGIN)}. lost (a pessoa não vai voltar; o motivo; vazio desfaz): ${options(LOST_REASON)}; sem motivo dito, pergunte. optOut com value on: parar as mensagens automáticas para ela; só a própria pessoa volta a receber, então nunca ofereça o contrário.`,
  '- client_package: pacote que o cliente COMPROU (serviceName é o nome do pacote; sessions e priceCents só se ele disse, o que já está cadastrado a tela completa; fromDay se disse o dia da compra; enabled true se já pagou). package_add é outra coisa: pacote novo à venda para todos.',
  '- client_session: UMA sessão do pacote do cliente, usada (enabled true) ou devolvida (enabled false): "o Carlos usou uma sessão" é clients ["Carlos"], enabled true, sem perguntar qual pacote. Atendimento marcado como "Compareceu" já desconta sozinho.',
  '- Dado de saúde (dor, diagnóstico, exame, remédio) não entra em etiqueta nem em outro dado: diga que isso não fica na ficha. Anotação, saldo, histórico ou "quem são meus clientes" você não vê: abra a tela customers. Telefone e apagar cliente também não se mudam aqui.',
];
