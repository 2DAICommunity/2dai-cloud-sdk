// The one polling loop behind `generate.*({ wait: true })`, `queue.waitFor` and `studio.runs.waitFor`. Internal.
//
// The job being waited on already exists and may already be charged, so a failed read must never lose it: a
// transient failure (network, timeout, 429, 5xx) is read again at the next tick until the deadline, and every error
// that leaves the loop carries the job's id in `details` (`queueId` / `runId`).

import { ApiError, TimeoutError } from './errors';

export interface WaitLoop<T> {
  /** One read of the job's state. */
  read: (signal?: AbortSignal) => Promise<T>;
  /** True once the job has ended. */
  ended: (state: T) => boolean;
  intervalMs: number;
  timeoutMs: number;
  signal?: AbortSignal;
  /** The job's id, copied into the `details` of every error that leaves the loop. */
  ids: { queueId?: string; runId?: string };
  /** A longer deadline (ms from the start) once a reading shows a longer job, e.g. a clip. */
  extend?: (state: T) => number | undefined;
  /** The `TimeoutError` message: `last` is the last state read, `failed` the error of the last read when it failed. */
  timeoutMessage: (timeoutMs: number, last: T | undefined, failed: ApiError | undefined) => string;
}

export async function waitUntil<T>(loop: WaitLoop<T>): Promise<T> {
  const { signal, intervalMs, ids } = loop;
  const startedAt = Date.now();
  let timeoutMs = loop.timeoutMs;
  let last: T | undefined;
  for (;;) {
    // A caller abort is a cancel, not a deadline: the same `ABORTED` the transport throws mid-request.
    if (signal?.aborted) throw new ApiError('ABORTED', 0, 'Wait aborted.', { ...ids });
    let failed: ApiError | undefined;
    try {
      last = await loop.read(signal);
    } catch (err) {
      if (signal?.aborted || !isTransient(err)) throw withIds(err, ids);
      failed = err;
    }
    if (!failed && last !== undefined) {
      if (loop.ended(last)) return last;
      const longer = loop.extend?.(last);
      if (longer !== undefined && longer > timeoutMs) timeoutMs = longer;
    }
    if (Date.now() + intervalMs >= startedAt + timeoutMs) {
      const { queueId, ...rest } = ids;
      throw new TimeoutError(loop.timeoutMessage(timeoutMs, last, failed), queueId, Object.keys(rest).length ? rest : undefined);
    }
    await sleep(intervalMs, signal);
  }
}

/** A failed read worth repeating: no answer (network, timeout), an unreadable one, a 408 / 429 or any 5xx. A caller
 *  abort never is. */
export function isTransient(err: unknown): err is ApiError {
  if (!(err instanceof ApiError)) return false;
  if (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT' || err.code === 'BAD_RESPONSE') return true;
  return err.httpStatus === 408 || err.httpStatus === 429 || err.httpStatus >= 500;
}

/** Copies the job ids into `err.details` (never over an id the server sent). */
function withIds(err: unknown, ids: Record<string, string | undefined>): unknown {
  if (err instanceof ApiError) {
    for (const [k, v] of Object.entries(ids)) if (v !== undefined && err.details[k] === undefined) err.details[k] = v;
  }
  return err;
}

/** Resolves after `ms`, or at once on abort. The abort listener is removed when the timer fires, so a long wait on
 *  one signal never stacks listeners. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const onAbort = () => { clearTimeout(t); resolve(); };
    const t = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}
