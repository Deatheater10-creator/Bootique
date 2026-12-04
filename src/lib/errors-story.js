// Maps an AiError.code to a copy key (Req 6.10). The helper's own friendly message is
// shown separately by the caller; this is only the story-style line.
import { t } from '../content/copy.js';

export const STORY_KEYS = {
  limit_reached: 'err.story.limit',
  timeout: 'err.story.timeout',
  busy: 'err.story.busy',
  images_unavailable: 'err.story.images',
  network: 'err.story.network',
  internal_error: 'err.story.generic',
  store_unavailable: 'err.story.generic',
  missing_env: 'err.story.generic',
  conversion_failed: 'err.story.generic',
  invalid_token: 'err.story.generic',
  bad_request: 'err.story.generic',
  refused: 'err.story.generic',
};

/** Copy key for an error code. `aborted` has no key (returns ''). Unknown codes give the generic key. */
export function storyKey(code) {
  if (code === 'aborted') return '';
  return Object.hasOwn(STORY_KEYS, code) ? STORY_KEYS[code] : 'err.story.generic';
}

/** Story text for an error; '' for aborted. */
export function storyMessage(err) {
  const key = storyKey(err && err.code);
  return key ? t(key) : '';
}
