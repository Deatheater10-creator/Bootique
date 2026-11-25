// Test helper for the AI pipeline: import first in every tests/ai-pipeline/*.test.js.
// Forces mock mode with no delays, the dev token secret, and no Upstash store.
// node --test runs each test file in its own process, so this only affects files that import it.

process.env.MOCK_AI = '1';
process.env.MOCK_DELAY_CONCEPT_MS = '0';
process.env.MOCK_DELAY_VIEW_MS = '0';
process.env.MOCK_DELAY_FORGE_MS = '0';
process.env.TOKEN_SECRET = '';

for (const name of [
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
]) {
  delete process.env[name];
}
