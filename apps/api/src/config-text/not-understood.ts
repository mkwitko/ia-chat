// H-109: what the owner sees when the sentence is unsupported or ambiguous: no guess, and the
// screens where each thing is done by hand (the panel's own paths).

export const NOT_UNDERSTOOD = {
  message:
    'Não entendi bem esse pedido, então não mudei nada. Faça pela tela que cuida disso ou escreva de outro jeito, dizendo o dia, o serviço ou o valor.',
  links: [
    { label: 'Horários de atendimento', to: '/mais/consultorio/horarios' },
    { label: 'Folgas e férias', to: '/mais/consultorio/horarios/folgas' },
    { label: 'Serviços e preços', to: '/mais/consultorio/servicos' },
    { label: 'Perguntas e respostas', to: '/mais/assistente/base' },
    { label: 'Dados do consultório', to: '/mais/consultorio/negocio' },
  ],
} as const;
