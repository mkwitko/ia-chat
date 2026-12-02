// CEP lookup on ViaCEP (free, no key, CORS open). Only the business address goes there, never patient data.

export const CEP_LENGTH = 8;
const PREFIX_LENGTH = 5;
const NOTHING = '';
const STRING = 'string';
const VIACEP_URL = (digits: string) => `https://viacep.com.br/ws/${digits}/json/`;

export const cepDigits = (value: string): string =>
  value.replaceAll(/\D/g, NOTHING).slice(0, CEP_LENGTH);

/** 00000-000 as the user types. */
export function maskCep(value: string): string {
  const digits = cepDigits(value);
  return digits.length > PREFIX_LENGTH
    ? `${digits.slice(0, PREFIX_LENGTH)}-${digits.slice(PREFIX_LENGTH)}`
    : digits;
}

export interface CepAddress {
  logradouro: string;
  bairro: string;
  localidade: string;
  uf: string;
}

const FIELDS = ['logradouro', 'bairro', 'localidade', 'uf'] as const;

/** ViaCEP answers 200 with { erro: true } for a CEP that does not exist; this guard rejects it too. */
function isCepAddress(body: unknown): body is CepAddress {
  if (!(body instanceof Object)) return false;
  return FIELDS.every((field) => typeof Reflect.get(body, field) === STRING);
}

/** "Rua X, Bairro, Cidade - UF, CEP 00000-000"; empty parts are skipped (small towns have one CEP). */
export function formatCepAddress(found: CepAddress, cep: string): string {
  const city = `${found.localidade} - ${found.uf}`;
  return [found.logradouro, found.bairro, city, `CEP ${maskCep(cep)}`]
    .filter((part) => part.trim() !== NOTHING)
    .join(', ');
}

/** The address for a full CEP, or null when it does not exist or ViaCEP is unreachable. */
export async function lookupCep(cep: string): Promise<CepAddress | null> {
  const digits = cepDigits(cep);
  if (digits.length !== CEP_LENGTH) return null;
  try {
    const response = await fetch(VIACEP_URL(digits));
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return isCepAddress(body) ? body : null;
  } catch {
    return null;
  }
}
