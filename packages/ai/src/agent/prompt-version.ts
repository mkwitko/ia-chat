import { createHash } from 'node:crypto';
import { CARE_RULES, PLATFORM_RULES, PRICES_ALLOWED, PRICES_FORBIDDEN } from './rules.ts';

// JOR-01 (3E minimum): the fixed rules block every tenant's prompt starts with, as a short hash.
// Each turn keeps it (`turns.prompt_version`), to compare answers across a rules change and to
// roll one back. The tenant's profile and the turn state are not part of it.

const HASH_LENGTH = 12;
const SEPARATOR = '\n\n';

export const PROMPT_VERSION = createHash('sha256')
  .update([PLATFORM_RULES, CARE_RULES, PRICES_ALLOWED, PRICES_FORBIDDEN].join(SEPARATOR))
  .digest('hex')
  .slice(0, HASH_LENGTH);
