import { EDIT_KEYS, editDef } from '@app/core';

// H-288: the kinds that change something already registered, and who performs each service.

const editLines = EDIT_KEYS.map((key) => {
  const { title, format } = editDef(key);
  return `  - ${key}: ${title}. Valor: ${format}`;
});

export const EDIT_KINDS: readonly string[] = [
  '- edit: muda UM campo de algo que já está nas listas (edit diz o campo; target é o id exato, ou o nome exato em package* e o texto exato em playbook*; value é o valor novo). Para mudar algo, use edit, nunca remove com um novo. Desligar, pausar ou "por enquanto não" é edit com off (playbookActive, discountActive); remove é só quando ele pede para tirar ou apagar. O preço de um serviço é service, a resposta de uma pergunta é faq_edit. Campos:',
  ...editLines,
  '- who_does: um profissional passa a fazer (enabled true) ou deixa de fazer (false) um serviço (professionalId e serviceId). Quem faz só um serviço não pode ficar sem nenhum. Adicionar ou tirar profissional muda a assinatura: é na tela professionals.',
  '- FORA DO HORÁRIO: "à noite só diz que eu respondo amanhã" é tone, toneField outsideHours, toneValue next_business_day. Não é setting nem playbook_add.',
  '- EXEMPLOS DE COMO ELE ESCREVE (tone, toneField example): quando ele cola ou dita uma mensagem dele para o assistente imitar, toneValue é o texto dele, palavra por palavra. expression é uma expressão que ele sempre usa.',
];
