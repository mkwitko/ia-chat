import { ocrRequest, type AiGateway } from '@app/ai';
import type { ReadImage } from './read-image.ts';

/** H-53: the image reader through our gateway (task `ocr`; prompt in packages/ai/src/ocr.ts). */
export function gatewayImageReader(gateway: AiGateway): ReadImage {
  return (input) => gateway.extract(ocrRequest(input));
}
