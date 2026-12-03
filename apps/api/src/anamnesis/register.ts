import type { FastifyInstance } from 'fastify';
import type { ApiEnv } from '../env.ts';
import { registerAnamnesisCustomerRoutes } from './customer-routes.ts';
import { registerAnamnesisPublicRoutes } from './public-routes.ts';
import { registerAnamnesisSettingsRoutes } from './settings-routes.ts';

const TRAILING_SLASH = /\/$/;

/** H-81: the questionnaire settings, the client page section and the public link. */
export function registerAnamnesis(
  app: FastifyInstance,
  env: Pick<ApiEnv, 'HEALTH_DATA_KEY' | 'WEB_ORIGIN'>,
): void {
  const key = env.HEALTH_DATA_KEY;
  registerAnamnesisSettingsRoutes(app);
  registerAnamnesisCustomerRoutes(app, {
    key,
    webOrigin: env.WEB_ORIGIN.replace(TRAILING_SLASH, ''),
  });
  registerAnamnesisPublicRoutes(app, key);
}
