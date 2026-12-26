// The provider's file is read in pieces and refused past the limit: one huge document must not take
// the worker's memory, and with it every queue. WhatsApp itself allows more only for documents.
export const MAX_MEDIA_BYTES = 26_214_400;
const TOO_BIG = 'media larger than the limit';

export async function readMedia(response: Response, limit = MAX_MEDIA_BYTES): Promise<Buffer> {
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw new Error(TOO_BIG);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const body: AsyncIterable<Uint8Array> | null = response.body;
  if (!body) return Buffer.alloc(0);
  for await (const chunk of body) {
    size += chunk.byteLength;
    if (size > limit) throw new Error(TOO_BIG);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
