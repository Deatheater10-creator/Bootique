// Vertex image client: Nano Banana through Vertex AI with a service account (task 10.1).
// Used only when IMAGE_PROVIDER=vertex (image.js picks the provider).
//
// - Lazy: the SDK and the client are created on the first paint(), never at import.
//   Tests inject `sdk`, a factory `(options) => ({ models: { generateContent(params) } })`.
// - Interface (paint-service): paint({ prompt, referenceImage, signal }) -> { data, mimeType }.
//   `mimeType` is whatever Google returned. paint-service sets jpeg=true only for image/jpeg
//   with JPEG magic bytes, so a PNG answer is passed on with jpeg:false.
// - Safety block with no image: error with `code: 'safety'` (paint-service -> "refused").
//   No image and no safety reason: plain error (paint-service -> internal_error).
// - 429: error with `status: 429`.
// - GOOGLE_SERVICE_ACCOUNT_JSON that is not valid JSON gives missing_env naming the variable.
//   The value is never echoed or logged.
import { missingEnvError, withDetail } from './errors.js';
import { defaultSdkFactory, isSafetyBlock, toSafeError, detailFromResponse } from './gemini.js';

export const VERTEX_REQUIRED_ENV = ['GOOGLE_CLOUD_PROJECT', 'GOOGLE_SERVICE_ACCOUNT_JSON', 'IMAGE_MODEL'];

export function parseServiceAccount(raw) {
  let creds;
  try {
    creds = JSON.parse(raw);
  } catch {
    throw missingEnvError(['GOOGLE_SERVICE_ACCOUNT_JSON']);
  }
  if (!creds || typeof creds !== 'object' || Array.isArray(creds)) {
    throw missingEnvError(['GOOGLE_SERVICE_ACCOUNT_JSON']);
  }
  return creds;
}

function toBase64(data) {
  if (typeof data === 'string') return data;
  return Buffer.from(data).toString('base64');
}

/**
 * @param {{ env?: object, sdk?: (options: object) => object | Promise<object> }} [opts]
 */
export function createVertexImageClient({ env = process.env, sdk = defaultSdkFactory } = {}) {
  let clientPromise = null;
  const getClient = () => {
    if (!clientPromise) {
      const missing = VERTEX_REQUIRED_ENV.filter((n) => typeof env[n] !== 'string' || env[n].trim() === '');
      if (missing.length) throw missingEnvError(missing);
      const credentials = parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON);
      clientPromise = Promise.resolve(sdk({
        vertexai: true,
        project: env.GOOGLE_CLOUD_PROJECT,
        location: env.GOOGLE_CLOUD_LOCATION || 'global',
        googleAuthOptions: { credentials },
      }));
      clientPromise.catch(() => { clientPromise = null; });
    }
    return clientPromise;
  };

  return {
    async paint({ prompt, referenceImage, signal } = {}) {
      const parts = [{ text: prompt }];
      if (referenceImage && referenceImage.data) {
        parts.push({
          inlineData: {
            mimeType: referenceImage.mimeType || 'image/jpeg',
            data: toBase64(referenceImage.data),
          },
        });
      }
      let response;
      try {
        const client = await getClient();
        response = await client.models.generateContent({
          model: env.IMAGE_MODEL,
          contents: [{ role: 'user', parts }],
          config: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio: '3:4', outputMimeType: 'image/jpeg' },
            ...(signal ? { abortSignal: signal } : {}),
          },
        });
      } catch (e) {
        if (e && e.name === 'FriendlyError') throw e;
        throw toSafeError(e, 'image model', 'vertex');
      }

      const candidateParts = (response && response.candidates && response.candidates[0]
        && response.candidates[0].content && response.candidates[0].content.parts) || [];
      const imagePart = candidateParts.find((p) => p && p.inlineData && p.inlineData.data);
      if (imagePart) {
        return {
          data: Buffer.from(imagePart.inlineData.data, 'base64'),
          mimeType: imagePart.inlineData.mimeType || 'image/jpeg',
        };
      }
      const err = new Error(isSafetyBlock(response) ? 'image model blocked' : 'image model returned no image');
      if (isSafetyBlock(response)) err.code = 'safety';
      withDetail(err, detailFromResponse(response, 'vertex'));
      throw err;
    },
  };
}
