const CENTS = 100;
const MONEY_DECIMALS = 2;

/** "R$ 200,00", the way the panel writes money. */
export const formatReais = (cents: number): string =>
  `R$ ${(cents / CENTS).toFixed(MONEY_DECIMALS).replace('.', ',')}`;
