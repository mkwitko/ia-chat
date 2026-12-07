// What may be saved as a contact's name: a few words of letters. The judge catches the rest.

export const MAX_NAME_LENGTH = 80;
// ponytail: up to 5 words of letters; longer real names are cut off, the judge catches the rest.
const MAX_NAME_WORDS = 5;
const NAME_PATTERN = /^\p{L}[\p{L}'’.-]*$/u;
export const NAME_TARGET = 'contacts.name';

export function looksLikeName(text: string): boolean {
  const words = text.trim().split(/\s+/);
  return words.length <= MAX_NAME_WORDS && words.every((word) => NAME_PATTERN.test(word));
}
