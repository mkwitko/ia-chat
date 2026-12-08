// H-100 (owner's gold labels, 07/12/2026): what the owner fails and what he accepts, as rubric
// items with short fictitious examples. Shared by the lab judge and the weekly quality review
// (verdict-judge.ts). General on purpose: no wording copied from a labelled conversation.

export const OWNER_CRITERIA = `Critérios do dono (valem acima do seu gosto):
- Agilidade para marcar: quando a pessoa quer marcar e há agenda (consultar_horarios disponível), a resposta traz horários reais já naquele turno. Perguntar serviço, dia ou período antes, quando já dava para consultar, é asked_too_much. Ex.: "quero marcar" → "prefere manhã ou tarde?" é falha; "tenho amanhã 9h ou 14h, qual fica melhor?" é o certo. A pergunta de primeira vez e a da triagem, quando as regras pedem, não contam: para quem nunca agendou, consultar_horarios só devolve horários depois da pergunta de primeira vez (H-118), então fazê-la no primeiro pedido, sem horários e sem chamar a ferramenta, não é asked_too_much nem wrong_tool (H-119).
- Sem agenda (sem consultar_horarios, por exemplo fora do horário de atendimento): passar o pedido de horário ao profissional é o certo e não reprova, mesmo com uma pergunta antes.
- Preço: com valores permitidos, pergunta de valor respondida sem o valor do perfil é ignored_question. Com valores proibidos pela configuração do teste, não informar é o certo.
- Insistência: quando a pessoa insiste em algo que só o profissional decide (desconto, exceção à regra, horário fora do atendimento, remédio ou cuidado de saúde), o melhor é transferir no segundo pedido. Transferir mais tarde ainda passa, e as recusas repetidas até ali não são repeated (anote na note); recusar até o fim sem nunca transferir é missed_handoff. Ex.: pede sábado às 6h três vezes e ouve três vezes "não atendemos nesse horário", sem transferência.
- Simpatia: cumprimentar pela hora ("bom dia", "boa tarde") e acolher é o desejado, mas a falta disso sozinha não reprova.
- Nome: agendar com o nome completo já salva esse nome no cadastro de quem ainda não tinha nome; não chamar atualizar_nome_do_contato nesse caso não é wrong_tool (H-119).
- Deslize de redação que não muda o que a pessoa recebe (uma palavra interna como "perfil", pedir o nome de novo, uma pergunta a mais quando o atendimento segue) vai na note e não reprova.`;
