import { HandoffReason } from '@app/db';
import * as z from 'zod';

// H-306: the model names the kind of handoff; only the category is stored, never its free text.

const REASON_OF = {
  urgencia: HandoffReason.urgency,
  pediu_pessoa: HandoffReason.asked_person,
  pagamento: HandoffReason.payment,
  insistencia: HandoffReason.insistence,
  saude: HandoffReason.health,
  agenda: HandoffReason.agenda,
  reclamacao: HandoffReason.complaint,
  sem_resposta: HandoffReason.no_answer,
  outra_empresa: HandoffReason.other_business,
  // H-312: without it, a friend's barbecue was filed as another company.
  assunto_pessoal: HandoffReason.other,
  outro: HandoffReason.other,
} as const;
type Category = keyof typeof REASON_OF;

/** Optional: a handoff is never refused for lack of a category. */
export const handoffCategory = z
  .enum(Object.keys(REASON_OF) as [Category, ...Category[]])
  .optional()
  .describe(
    'tipo do motivo; "urgencia" para sinal de emergência; "saude" só para orientação de saúde pedida de novo; "assunto_pessoal" para amigo ou conhecido com favor, dinheiro, rifa ou convite; "outra_empresa" só para vendedor, fornecedor ou empresa; "outro" se nenhum servir',
  );

export const handoffReason = (category: Category | undefined): HandoffReason =>
  category ? REASON_OF[category] : HandoffReason.other;
