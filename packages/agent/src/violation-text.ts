import { Violation } from '@app/ai';

// Spec 04, "Validação da saída": what the retry tells the model about each refused reply.

export const VIOLATION_TEXT: Readonly<Record<Violation, string>> = {
  [Violation.empty]: 'a resposta veio vazia',
  [Violation.tooLong]: 'a resposta passou de 900 caracteres; seja mais concisa',
  [Violation.systemMarkup]: 'a resposta tinha marcação de sistema',
  [Violation.forbiddenPrice]: 'a especialidade proíbe informar valores',
  [Violation.unknownPrice]: 'citou um valor que não está no perfil nem veio de ferramenta',
  [Violation.unknownTime]:
    'citou um horário que não veio de ferramenta. Se o paciente pediu um horário que não está livre, diga que esse não está livre sem repetir o número e ofereça os horários que consultar_horarios devolver (chame de novo se precisar)',
  [Violation.unknownSlot]:
    'citou um dia com horário que consultar_horarios não devolveu; cite o dia e o horário exatamente como a ferramenta devolveu (chame de novo se precisar)',
  [Violation.unconfirmedAction]:
    'afirmou uma ação (agendar, cancelar, remarcar) sem a ferramenta confirmar',
  [Violation.unconfirmedPayment]:
    'disse que um pagamento foi recebido; você nunca sabe disso: diga que o profissional confere o pagamento',
  [Violation.forbiddenTerm]: 'usou um termo proibido pela especialidade',
  [Violation.clinicalConduct]: 'deu orientação clínica',
  [Violation.internalTerm]:
    'usou uma palavra interna (perfil, ferramenta, sistema, prompt, base de conhecimento); fale como a recepção ("aceitamos Pix"), sem dizer de onde vem a informação',
  [Violation.unknownLink]:
    'escreveu um link de agendamento que não veio de enviar_link_agendamento; use só o link que a ferramenta devolveu',
  [Violation.unbackedPaymentLink]:
    'escreveu um link de pagamento que não veio de enviar_link_pagamento; use só o link que a ferramenta devolveu, ou diga que o profissional envia o pagamento',
  [Violation.thirdPerson]:
    'falou do profissional em terceira pessoa ("com o Dr. ..."); você é o próprio profissional: fale em primeira pessoa ("tenho às 9h", "te respondo por aqui"), sem o seu nome',
  [Violation.thirdParty]:
    'deu a entender que outra pessoa tem horário ou consulta; diga só que não passa informação de outras pessoas, sem confirmar nem negar nada sobre ela',
  [Violation.unsentLink]:
    'ofereceu mandar o link de agendamento em vez de mandar; chame enviar_link_agendamento e mande o link que ela devolver nesta resposta, sem perguntar antes',
  [Violation.unbackedClaim]:
    'disse que tem horários (ou ofereceu consultar) sem chamar consultar_horarios; consulte antes de falar em horários',
  [Violation.ambiguousReference]:
    'a pessoa se referiu a um item da lista ("a primeira", "essa", "a outra") e a lista tinha mais de um: não cite valor. Pergunte qual ela quer dizer, por exemplo "A primeira consulta ou o primeiro serviço da lista?", e só depois diga o valor',
  [Violation.unaskedPrice]:
    'citou valor sem a pessoa ter perguntado de preço ou pagamento; o assistente nunca puxa o assunto do preço: responda só o que ela perguntou, sem valores, e diga o valor só se ela perguntar',
  [Violation.wrongDeadline]:
    'disse que o prazo de cancelamento passou (ou que vale) contra o que a listagem de agendamentos calculou (`dentro_do_prazo_de_cancelamento`); não conte horas nem datas: se está dentro do prazo, pergunte se confirma o cancelamento; se está fora, diga que o profissional responde',
  [Violation.unbackedHandoff]:
    'disse que o profissional vai responder (ou que passou a conversa) sem chamar transferir_para_humano; se a pessoa pediu para falar com o profissional, chame transferir_para_humano nesta resposta, senão não prometa isso',
  [Violation.deniedDay]:
    'disse que não há atendimento num dia; o profissional pode ter combinado direto, fora dos horários: nunca diga isso. Para marcar, diga só que não há horário livre para marcar nesse dia e ofereça outros; para pagamento ou chegada, siga a regra dela',
  [Violation.unknownContact]:
    'escreveu uma chave Pix, telefone, documento, e-mail ou site que não está nas informações do consultório; copie exatamente o que está lá ou diga que o profissional envia',
  [Violation.leftOut]:
    'deixou sem resposta uma pergunta ou pedido da última mensagem da pessoa; responda a todos com o que o perfil, a base ou as ferramentas dizem e, se não souber, chame registrar_duvida_sem_resposta',
  [Violation.wrongWeekday]:
    'juntou um dia da semana com um horário que só está livre em outro dia; confira o dia que consultar_horarios devolveu',
  [Violation.unbackedRecord]: 'disse que anotou ou registrou algo que nenhuma ferramenta registrou',
};
