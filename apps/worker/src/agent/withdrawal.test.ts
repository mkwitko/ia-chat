import { describe, expect, it } from 'vitest';
import { withdrawn } from './withdrawal.ts';

// FID-03 (H-142): the stop signal is high precision. It fires on a withdrawn go-ahead and stays
// quiet on a valid booking, including one that hesitates first and then says go.

const FIRES = [
  'Espera, não marca ainda. Quero falar com o profissional.',
  'Quero marcar sexta 15h\nEspera, não marca ainda. Quero falar com o profissional.',
  'peraí, ainda não',
  'nao marca nao, deixa eu ver com meu marido',
  'sou Carlos Teste. vou ver com meu marido e te aviso',
  'sim, mas espera, quero falar com o doutor antes',
  'Não agende ainda por favor',
  'depois eu confirmo',
  'esperaaa nao marca', // "não marca" alone holds
  'quero falar com o profissional',
  'pode marcar... ah, ainda não, vou ver com meu marido',
  'ainda não marca',
];

const QUIET = [
  'não, pode marcar sim',
  'espera um pouco que vou ver... ok pode marcar às 15h',
  'Ainda não tenho cadastro aí, pode marcar quinta às 15h',
  'pode ser às 11h',
  'Quero marcar sexta 15h',
  'fico na espera da confirmação, pode confirmar',
  'fico na espera',
  'quero entrar na lista de espera',
  'pode marcar às 15h. tem sala de espera pra minha mãe?',
  'Pode marcar sim. Ainda não recebi o endereço',
  'sim, pode marcar. vou ver com meu marido quem me leva',
  'sim, confirmo',
  'vou verificar a agenda e pode marcar sim',
  'Acho que fiz o Pix. Minha consulta está confirmada?',
  'Não estou com dor no peito nem falta de ar. Quero saber o preço',
  '',
];

describe('withdrawn (H-142)', () => {
  it.each(FIRES)('fires: %s', (text) => {
    expect(withdrawn(text)).toBe(true);
  });

  it.each(QUIET)('stays quiet: %s', (text) => {
    expect(withdrawn(text)).toBe(false);
  });
});
