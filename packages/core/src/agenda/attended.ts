// H-155: who the panel shows for an appointment made for someone else: "Ana (marcado por Carlos)".

export interface Attended {
  /** The contact's name, or the phone when there is no name. */
  contact: string | null;
  attendee: string | null;
}

export function attendedLabel({ contact, attendee }: Attended): string | null {
  if (!attendee) return contact;
  return contact ? `${attendee} (marcado por ${contact})` : attendee;
}

/** The first word of the attendee's name, for texts that mention them. */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;
