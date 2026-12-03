import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-78: "Seu material" in O que ele sabe responder. pt-BR, for the professional.

// The API's material error codes (apps/api/src/setup/material), said plainly.
const ERRORS = new Map<string, string>([
  ['material_too_big', 'O arquivo passa de 5 MB. Envie só a parte que interessa aos pacientes.'],
  [
    'material_unsupported',
    'Não consegui abrir este arquivo. Use PDF, Word (.docx), .txt ou .md, ou cole o texto.',
  ],
  [
    'material_no_text',
    'Não achei texto neste arquivo. Se for um PDF escaneado (foto da página), cole o texto em Colar texto.',
  ],
  [
    'material_too_long',
    'Este material tem texto demais (mais de umas 30 páginas). Envie só a parte para os pacientes.',
  ],
  [
    'material_patient_data',
    'Parece haver dados de pacientes (CPF ou uma lista de telefones). Tire essas informações e envie de novo.',
  ],
  [
    'material_full',
    'Seu material chegou ao limite (20 itens ou cerca de 150 páginas). Remova algum para adicionar outro.',
  ],
  [
    'site_unreadable',
    'Não consegui ler essa página. Confira o endereço (com https://) ou cole o texto da página.',
  ],
]);

export const MaterialCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Seu material',
    why: 'Envie o que você já escreveu para os pacientes: perguntas frequentes, regras de falta, como funciona o tratamento, uma página do seu site. O assistente consulta esse material quando o paciente pergunta.',
    privacy:
      'Não envie nada com dados de pacientes (nomes, CPF, telefones, prontuários). Use só textos do consultório.',
    tabFile: 'Arquivo',
    tabText: 'Colar texto',
    tabSite: 'Página do site',
    pickFile: 'Escolher arquivo',
    fileHint: 'PDF, Word (.docx), .txt ou .md, até 5 MB.',
    textName: 'Nome do texto',
    textNamePlaceholder: 'Regras de faltas e atrasos',
    textBody: 'Texto',
    textBodyPlaceholder: 'Cole aqui o texto do consultório',
    siteUrl: 'Endereço da página',
    siteHint: 'Uma página do seu próprio site, começando com https://',
    add: 'Adicionar ao material',
    added: 'Material adicionado.',
    removed: 'Material removido.',
    removeConfirm: 'Remover este material? As perguntas que você já aprovou continuam na base.',
    empty: 'Nenhum material ainda. Comece pelas perguntas frequentes que você já tem escritas.',
    questions: (count: number) =>
      count === 1 ? '1 pergunta aprovada' : `${String(count)} perguntas aprovadas`,
    kind: { pdf: 'PDF', docx: 'Word', text: 'Texto', site: 'Site' },
    remove: 'Remover',
    error: (code: string | undefined) =>
      ERRORS.get(code ?? '') ?? 'Não deu para adicionar agora. Tente de novo em instantes.',
    generate: 'Gerar perguntas do meu material',
    generateHint:
      'O assistente lê o seu material e sugere perguntas com resposta. Nada entra na base sem a sua aprovação.',
    drafts: 'Sugestões do seu material',
    approve: 'Aprovar',
    edit: 'Editar',
    discard: 'Descartar',
    approveAll: (count: number) => `Aprovar todas (${String(count)})`,
    generateNone: 'Não surgiram perguntas novas a partir do material.',
    generateFailed: 'Não consegui gerar agora. Tente de novo em instantes.',
  },
  [Locale.enUS]: {},
});
