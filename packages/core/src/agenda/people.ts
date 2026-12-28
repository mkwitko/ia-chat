// H-273: a couple is served in consecutive slots, one per person, booked as a single visit.

export const ONE_PERSON = 1;
export const TWO_PEOPLE = 2;

/** "Sessão (2 pessoas)"; the label alone for one person. */
export const withPeople = (label: string, people: number): string =>
  people > ONE_PERSON ? `${label} (${String(people)} pessoas)` : label;
