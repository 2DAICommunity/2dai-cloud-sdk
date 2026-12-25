// Queue namespace + the generation wait used by `generate.*({ wait: true })`.

import { normalizeQueue, TERMINAL_STATUSES } from './internal';
import { waitUntil } from './wait';
import type { Http } from './http';
import type { QueueBatch, QueueState, WaitOptions } from './types';

export interface QueueNamespace {
  /** One-shot status read. Scope `read`. */
  get(queueId: string, signal?: AbortSignal): Promise<QueueState>;
  /** Several status reads in one request (`GET /v1/queue?ids=…`, server 2.15.7+): up to 50 ids once duplicates are
   *  dropped. `items` keeps the order asked; `missing` lists the ids that are unknown or not yours. 400
   *  `QUEUE_IDS_REQUIRED` (no id), `TOO_MANY_QUEUE_IDS` (`max`, `got`), `INVALID_QUEUE_ID` (`queueId`). Scope `read`. */
  getMany(queueIds: string[], signal?: AbortSignal): Promise<QueueBatch>;
  /** Poll until the item reaches a terminal state (or the deadline). Resolves
   *  on ANY terminal status — inspect `.status`; it does not throw on failure.
   *  Without `timeoutMs` the deadline is 15 min, 60 min for a video job. A read that fails for a moment (network,
   *  429, 5xx) is retried at the next tick; past the deadline it throws `TimeoutError` (with `queueId`) while the
   *  job keeps running. Scope `read`. */
  waitFor(queueId: string, opts?: WaitOptions): Promise<QueueState>;
  /** Cancel a PENDING item — the charge is refunded and the queue slot
   *  released. Only works before a worker picks the job up: once it is
   *  processing there is no abort hook and the server answers 409
   *  `NOT_PENDING` (with the current status in `details.status`). Scope `generate`. */
  cancel(queueId: string, signal?: AbortSignal): Promise<{ queueId: string; status: 'cancelled' }>;
}

/** Default deadline of a video job (`generate.video`, `similar` or `queue.waitFor` of a clip) when the caller sets no
 *  `timeoutMs`: a long clip renders for 20 min and more, and may first wait up to 10 min for a free GPU (3.9.0). */
export const VIDEO_WAIT_TIMEOUT_MS = 3_600_000;

/** Default deadline of any other generation: a two-pass image may first wait up to 10 min for a free GPU (3.9.0). */
const WAIT_TIMEOUT_MS = 900_000;

export function createQueue(http: Http): QueueNamespace {
  return {
    get: (queueId, signal) => getQueue(http, queueId, signal),
    async getMany(queueIds, signal) {
      const raw = await http.request<any>('GET', '/v1/queue', { signal, query: { ids: queueIds.join(',') } });
      return {
        items: Array.isArray(raw?.items) ? raw.items.map((r: any) => normalizeQueue(r, http.baseUrl)) : [],
        missing: Array.isArray(raw?.missing) ? raw.missing.filter((id: unknown): id is string => typeof id === 'string') : [],
      };
    },
    waitFor: (queueId, opts) => pollQueue(http, queueId, { ...opts, videoTimeoutMs: opts?.timeoutMs === undefined ? VIDEO_WAIT_TIMEOUT_MS : undefined }),
    cancel: (queueId, signal) => http.request('POST', `/v1/queue/${encodeURIComponent(queueId)}/cancel`, { signal }),
  };
}

export async function getQueue(http: Http, queueId: string, signal?: AbortSignal): Promise<QueueState> {
  const raw = await http.request<any>('GET', `/v1/queue/${encodeURIComponent(queueId)}`, { signal });
  return normalizeQueue(raw, http.baseUrl);
}

/** Wait for a generation. `videoTimeoutMs` raises the deadline once the queue reports a clip (a job whose kind was
 *  unknown up front: `similar`, `queue.waitFor`). */
export function pollQueue(http: Http, queueId: string, opts: WaitOptions & { videoTimeoutMs?: number } = {}): Promise<QueueState> {
  const isClip = (s: QueueState) => s.videoModel !== undefined || s.videoEngine !== undefined;
  return waitUntil<QueueState>({
    read: (signal) => getQueue(http, queueId, signal),
    ended: (s) => TERMINAL_STATUSES.has(s.status),
    intervalMs: Math.max(250, opts.intervalMs ?? 2000),
    timeoutMs: Math.max(1000, opts.timeoutMs ?? WAIT_TIMEOUT_MS),
    signal: opts.signal,
    ids: { queueId },
    extend: (s) => (opts.videoTimeoutMs !== undefined && isClip(s) ? opts.videoTimeoutMs : undefined),
    timeoutMessage: (ms, last, failed) =>
      `Generation ${queueId} did not finish within ${ms}ms (last status: ${last?.status ?? 'unknown'}).`
      + (failed ? ` The last status read failed (${failed.code}).` : ''),
  });
}
