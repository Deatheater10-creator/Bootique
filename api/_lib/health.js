// Builds the /api/health body. Names and booleans only, never variable values.
import { isMockMode, getStoreKind, getUpstashVarPair, listEnvStatus } from './env.js';

/**
 * Full detail only in Mock_Mode or for local callers; otherwise just
 * mockMode and storeKind.
 */
export function buildHealth({ local }) {
  const mockMode = isMockMode();
  const body = { mockMode, storeKind: getStoreKind() };
  if (mockMode || local === true) {
    body.upstashVarPair = getUpstashVarPair();
    body.env = listEnvStatus();
  }
  return body;
}
