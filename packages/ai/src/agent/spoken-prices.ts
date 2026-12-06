// H-95: the patient's counter-offer ("se fizer por 130 eu fecho", "fica em 700") is a bare
// number. The refusal that quotes it ("não conseguimos fazer por R$ 130,00") was blocked as an
// invented price twice and handed off (lab batch 6: pechincha, piloto-compara-preco). Only the
// patient's side reads these: they are allowed just in a clause that refuses them (validate.ts).

const AMOUNT = /(?<![\d/:])(\d{1,3}(?:\.\d{3})+|\d{2,5})(?:,(\d{2}))?(?![\d/:h])/gi;
const THOUSANDS = /\./g;
const CENTS_PER_REAL = 100;

/** Every whole amount the patient wrote, in cents: "130", "R$ 1.800", "700,00". */
export function patientCentsIn(text: string): number[] {
  return [...text.matchAll(AMOUNT)].map(
    ([, reais = '', cents = '0']) =>
      Number(reais.replace(THOUSANDS, '')) * CENTS_PER_REAL + Number(cents),
  );
}
