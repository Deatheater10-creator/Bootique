// GET /api/mock-model: serves fixtures/model.glb. Mock_Mode only (404 otherwise).
// The mock forge-status returns this path as the GLB link.
import { loadFixture } from './_lib/mock.js';
import { FriendlyError, CODES, sendFriendlyError } from './_lib/errors.js';

export default async function handler(req, res) {
  try {
    const method = req && req.method ? String(req.method).toUpperCase() : 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      throw new FriendlyError(CODES.BAD_REQUEST, 'This door only opens with a GET.', 405);
    }
    if (process.env.MOCK_AI !== '1') {
      throw new FriendlyError(CODES.BAD_REQUEST, 'There is nothing behind this door.', 404);
    }
    const glb = loadFixture('model.glb');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'model/gltf-binary');
    res.setHeader('Content-Length', String(glb.length));
    res.statusCode = 200;
    res.end(method === 'HEAD' ? undefined : glb);
  } catch (e) {
    sendFriendlyError(res, e);
  }
}
