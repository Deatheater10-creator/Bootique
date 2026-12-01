// Image client entry point (task 10.1). One interface, two providers chosen by IMAGE_PROVIDER:
//   cloudflare (default when empty): Workers AI FLUX.2 [klein] 4B, see image-cloudflare.js
//   vertex: Nano Banana through Vertex AI, see image-vertex.js
// paint({ view, concept, prompt, referenceImage, alteration, signal }) -> { data, mimeType }.
// The provider is resolved on the first paint(), so creating the client never throws.
// Tests inject `fetch` (Cloudflare) or `sdk` (Vertex).
import { resolveImageProvider } from './env.js';
import { createCloudflareImageClient, CF_REQUIRED_ENV } from './image-cloudflare.js';
import { createVertexImageClient, VERTEX_REQUIRED_ENV } from './image-vertex.js';

/** Real-mode env names needed to paint with the configured provider (throws for an unknown one). */
export function requiredImageEnv(env = process.env) {
  return resolveImageProvider(env) === 'vertex' ? [...VERTEX_REQUIRED_ENV] : [...CF_REQUIRED_ENV];
}

/**
 * @param {{ env?: object, fetch?: typeof fetch, sdk?: (options: object) => object | Promise<object> }} [opts]
 */
export function createImageClient({ env = process.env, fetch, sdk, onDebug } = {}) {
  let impl = null;
  const getImpl = () => {
    if (!impl) {
      impl = resolveImageProvider(env) === 'vertex'
        ? createVertexImageClient({ env, sdk })
        : createCloudflareImageClient({ env, fetch, onDebug });
    }
    return impl;
  };
  return {
    async paint(args) {
      return getImpl().paint(args);
    },
  };
}
