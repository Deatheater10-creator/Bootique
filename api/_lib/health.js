// Builds the /api/health body. Names and booleans only, never variable values.
import {
  isMockMode, getStoreKind, getUpstashVarPair, listEnvStatus, imagesEnabled,
} from './env.js';

/**
 * Full detail only in Mock_Mode or for local callers; otherwise just
 * mockMode, storeKind and imagesEnabled (a plain boolean the page needs, not sensitive).
 */
export function buildHealth({ local }) {
  const mockMode = isMockMode();
  const body = { mockMode, storeKind: getStoreKind(), imagesEnabled: imagesEnabled() };
  if (mockMode || local === true) {
    body.upstashVarPair = getUpstashVarPair();
    body.env = listEnvStatus();
  }
  return body;
}
