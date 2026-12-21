import { autoMessageValue, type AutoMessageValues, type MessageTemplate } from '@app/core';
import type { Tx } from '../index.ts';

/**
 * H-214: the template to send outside the 24 h window. The tenant's active (approved) version
 * when it has one, else the signup default the caller already filled (`params`).
 */
export async function resolveTemplate(
  tx: Tx,
  input: { template: MessageTemplate; params: string[]; values: AutoMessageValues },
): Promise<{ template: MessageTemplate; params: string[] }> {
  const active = await tx.messageTemplateVersion.findFirst({
    where: { baseName: input.template.name, active: true },
  });
  if (!active) return { template: input.template, params: input.params };
  const { name, language, body, buttons } = active;
  const params = active.params.map((key) => autoMessageValue(key, input.values));
  return {
    template: { name, language, body, ...(buttons.length > 0 ? { buttons } : {}) },
    params,
  };
}
