// H-155: a name the person wrote only after a relation word ("minha mãe Ana", "o nome dela é Ana")
// is someone else's, never the contact's, even as the answer to the name question.

/** "sou a mãe da Ana": a relation, not the person's own name. */
export const RELATION = new Set([
  'mae',
  'pai',
  'filho',
  'filha',
  'esposa',
  'esposo',
  'marido',
  'irma',
  'irmao',
  'avo',
  'tia',
  'tio',
  'namorada',
  'namorado',
  'amiga',
  'amigo',
  'responsavel',
  'acompanhante',
  'paciente',
  'cliente',
]);
/** Pronouns that also point to the other person: "o nome dela é Ana". */
const OTHER = new Set(['dela', 'dele']);
/** How many words before the name a relation word still governs it. */
const REACH = 3;

/** True when every mention of the name's first word comes within reach of a relation word. */
export function relationOnly(
  name: readonly string[],
  texts: readonly (readonly string[])[],
): boolean {
  const mentions = texts.flatMap((words) =>
    words.flatMap((word, at) =>
      word === name[0] ? [words.slice(Math.max(0, at - REACH), at)] : [],
    ),
  );
  return (
    mentions.length > 0 &&
    mentions.every((before) => before.some((word) => RELATION.has(word) || OTHER.has(word)))
  );
}
