// Mock Tripo client for MOCK_AI=1. No network, no delays.
//
// Interface (the real client is task 9.3):
//   upload({ data, mimeType, filename, signal })      -> { fileToken }
//   startMultiviewTask({ uploads, lightGlb, signal }) -> { taskId }
//   status(taskId, { signal })  -> { status, progress, modelUrl?, sizeBytes? }; unknown id throws an error with status 404
//   balance({ signal })                               -> { balance, frozen }
//
// Task ids look like `mock-<startedAtMs>-<random hex>`, so task 9.2 can compute progress
// from the id alone, across separate function invocations.
import { randomBytes } from 'node:crypto';
import { getMockDelayMs, mockProgress, loadFixture } from './mock.js';

export const MOCK_MODEL_URL = '/api/mock-model';
/** Mock tasks older than this report failed (expired), like a real task whose result is gone. */
export const MOCK_TASK_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const MOCK_BALANCE = 300;

/** Reads the start time (ms) from a mock task id, or null when the id is not a mock id. */
export function parseMockTaskId(taskId) {
  const m = /^mock-(\d{1,16})-[0-9a-f]{6,}$/.exec(String(taskId));
  return m ? Number(m[1]) : null;
}

export function createMockTripoClient({ now = () => Date.now(), env = process.env } = {}) {
  let n = 0;
  return {
    async upload({ filename } = {}) {
      n += 1;
      const view = String(filename || 'view').replace(/\.[a-z0-9]+$/i, '').replace(/[^A-Za-z0-9_-]/g, '');
      return { fileToken: `mock-file-${view || 'view'}-${n}` };
    },
    async startMultiviewTask() {
      return { taskId: `mock-${now()}-${randomBytes(4).toString('hex')}` };
    },
    async status(taskId) {
      const startedAt = parseMockTaskId(taskId);
      if (startedAt === null) {
        const e = new Error('mock task not found');
        e.status = 404;
        throw e;
      }
      const t = now();
      if (t - startedAt > MOCK_TASK_MAX_AGE_MS) return { status: 'expired', progress: 0 };
      const progress = mockProgress(startedAt, t, getMockDelayMs('forge', env));
      if (progress >= 100) {
        return { status: 'success', progress: 100, modelUrl: MOCK_MODEL_URL, sizeBytes: loadFixture('model.glb').length };
      }
      return { status: progress === 0 ? 'queued' : 'running', progress };
    },
    async balance() {
      return { balance: MOCK_BALANCE, frozen: 0 };
    },
  };
}
