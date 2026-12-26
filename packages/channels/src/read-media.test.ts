import { expect, it } from 'vitest';
import { readMedia } from './read-media.ts';

const LIMIT = 10;

it('reads a file up to the limit', async () => {
  expect((await readMedia(new Response('0123456789'), LIMIT)).toString()).toBe('0123456789');
});

it('refuses a larger one, declared or not', async () => {
  const declared = new Response('x', { headers: { 'content-length': '11' } });
  await expect(readMedia(declared, LIMIT)).rejects.toThrow(/larger/);
  await expect(readMedia(new Response('01234567890'), LIMIT)).rejects.toThrow(/larger/);
});
