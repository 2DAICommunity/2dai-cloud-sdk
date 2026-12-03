// AI Pro Studio — look at, organise, run and schedule your existing workflows. Needs the opt-in `studio` scope:
// with `read` to look and quote, `manage` to organise, `generate` to run and to turn tasks on (it spends). Nothing
// here creates, duplicates or edits a workflow graph, and the raw graph is never sent.

import { ApiError, TimeoutError } from './errors';
import { createItemFolders, type WorkflowFoldersNamespace } from './item-folders';
import type { Http } from './http';
import type {
  StudioQuote,
  StudioQuoteParams,
  StudioRun,
  StudioRunListOptions,
  StudioRunPage,
  StudioRunParams,
  StudioRunRead,
  StudioTask,
  StudioTaskCreateParams,
  StudioTaskPage,
  StudioTaskPatch,
  StudioWorkflow,
  StudioWorkflowBatchAction,
  StudioWorkflowBatchResult,
  StudioWorkflowDetail,
  StudioWorkflowListOptions,
  StudioWorkflowPage,
  StudioWorkflowPatch,
  WaitOptions,
} from './types';

export interface StudioWorkflowsNamespace {
  /** A page of your workflows (A → Z by default). Scope `studio` + `read`. */
  list(opts?: StudioWorkflowListOptions): Promise<StudioWorkflowPage>;
  /** One workflow as a readable summary: boxes, input boxes (what a run may change), issues, task, recent runs.
   *  Scope `studio` + `read`. */
  get(workflowId: string, signal?: AbortSignal): Promise<StudioWorkflowDetail>;
  /** Rename, (un)favourite, lock / unlock. A body holding the graph answers 400 `GRAPH_EDIT_NOT_ALLOWED`. Scope
   *  `studio` + `manage`. */
  update(workflowId: string, patch: StudioWorkflowPatch, signal?: AbortSignal): Promise<StudioWorkflow>;
  /** File into a Studio folder; `'none'` or `null` takes it out. Scope `studio` + `manage`. */
  move(workflowId: string, workflowFolderId: string | null, signal?: AbortSignal): Promise<StudioWorkflow>;
  /** Send to the Studio trash: its live run stops after the current step and its task pauses. Scope `studio` +
   *  `manage`. */
  trash(workflowId: string, signal?: AbortSignal): Promise<StudioWorkflow>;
  /** Bring back from the trash (its task stays paused: turn it on again). Scope `studio` + `manage`. */
  restore(workflowId: string, signal?: AbortSignal): Promise<StudioWorkflow>;
  /** Delete for good — only a workflow in the trash (409 `NOT_IN_TRASH` otherwise); its task is deleted. Scope
   *  `studio` + `manage`. */
  delete(workflowId: string, signal?: AbortSignal): Promise<{ workflowId: string; deleted: true }>;
  /** Trash, restore or delete (trash only) up to 100 workflows. Scope `studio` + `manage`. */
  batch(action: StudioWorkflowBatchAction, workflowIds: string[], signal?: AbortSignal): Promise<StudioWorkflowBatchResult>;
  /** Delete for good every workflow in the trash. Scope `studio` + `manage`. */
  emptyTrash(signal?: AbortSignal): Promise<{ deleted: number }>;
}

export interface StudioRunsNamespace {
  /** Free estimate of a run with these inputs; writes nothing. Quote first, then run with `maxCostUsd`. Scope
   *  `studio` + `read`. */
  quote(workflowId: string, params?: StudioQuoteParams): Promise<StudioQuote>;
  /** Start a run of the saved graph. Every paid step is charged through this key (its spend cap, its Usage). One live
   *  run per workflow: a second one answers 409 `RUN_IN_PROGRESS` with the live `runId`, uncharged. Scope `studio` +
   *  `generate`. */
  run(workflowId: string, params?: StudioRunParams): Promise<StudioRun>;
  /** One run with its steps and outputs (archived runs too), and Studio's gate. Scope `studio` + `read`. */
  get(runId: string, signal?: AbortSignal): Promise<StudioRunRead>;
  /** Recent runs, newest first. Scope `studio` + `read`. */
  list(opts?: StudioRunListOptions): Promise<StudioRunPage>;
  /** Poll until the run ends (`active: false`). Resolves on any end status — inspect `status`. Default deadline 30
   *  min, then `TimeoutError` (with `runId`) while the run keeps going. */
  waitFor(runId: string, opts?: WaitOptions): Promise<StudioRun>;
  /** Stop after the current step; queued steps are refunded. 409 `NOT_ACTIVE` on an ended run. Scope `studio` +
   *  `generate`. */
  cancel(runId: string, signal?: AbortSignal): Promise<StudioRun>;
  /** Run again what failed, was skipped or cancelled; done steps are kept. The rest is charged to this key.
   *  `maxCostUsd` bounds what the resume charges from then on; without it the resume has no limit. Scope `studio` +
   *  `generate`. */
  resume(runId: string, opts?: { maxCostUsd?: number; signal?: AbortSignal }): Promise<StudioRun>;
}

export interface StudioTasksNamespace {
  /** Your tasks (one per workflow) and the task limits. Without `workflowId`, tasks of trashed workflows are left out.
   *  Scope `studio` + `read`. */
  list(opts?: { workflowId?: string; signal?: AbortSignal }): Promise<StudioTaskPage>;
  /** One task. Scope `studio` + `read`. */
  get(taskId: string, signal?: AbortSignal): Promise<StudioTask>;
  /** Create the task of a workflow — on by default, like the web. It fires on the scheduler in the account's name,
   *  bounded by its daily cap. Scope `studio` + `generate`. */
  create(params: StudioTaskCreateParams, signal?: AbortSignal): Promise<StudioTask>;
  /** Change a task. `title` and `enabled: false` need `manage`; the rest needs `generate`. Scope `studio`. */
  update(taskId: string, patch: StudioTaskPatch, signal?: AbortSignal): Promise<StudioTask>;
  /** Delete a task (the workflow stays). Scope `studio` + `manage`. */
  delete(taskId: string, signal?: AbortSignal): Promise<{ taskId: string; deleted: true }>;
}

export interface StudioNamespace {
  readonly workflows: StudioWorkflowsNamespace;
  readonly runs: StudioRunsNamespace;
  readonly tasks: StudioTasksNamespace;
  /** Studio folders (list / create / reorder / update / delete). */
  readonly folders: WorkflowFoldersNamespace;
}

/** Default deadline of `studio.runs.waitFor`: a run chains several generations, video ones included. */
export const STUDIO_RUN_WAIT_TIMEOUT_MS = 1_800_000;

const bool = (v: boolean | undefined) => (v === undefined ? undefined : v ? 'true' : 'false');

export function createStudio(http: Http): StudioNamespace {
  const wf = (id: string) => `/v1/studio/workflows/${encodeURIComponent(id)}`;
  const run = (id: string) => `/v1/studio/runs/${encodeURIComponent(id)}`;
  const task = (id: string) => `/v1/studio/tasks/${encodeURIComponent(id)}`;

  const getRun = (runId: string, signal?: AbortSignal) =>
    http.request<StudioRunRead>('GET', run(runId), { idempotent: true, signal });

  const workflows: StudioWorkflowsNamespace = {
    async list(opts = {}) {
      const raw = await http.request<Omit<StudioWorkflowPage, 'hasMore'>>('GET', '/v1/studio/workflows', {
        idempotent: true,
        signal: opts.signal,
        query: {
          workflowFolderId: opts.workflowFolderId,
          favorite: bool(opts.favorite),
          q: opts.search,
          sort: opts.sort,
          trashed: opts.trashed ? 'true' : undefined,
          limit: opts.limit,
          page: opts.page,
        },
      });
      const list = Array.isArray(raw?.workflows) ? raw.workflows : [];
      const page = raw?.page ?? 1;
      const limit = raw?.limit ?? list.length;
      return { ...raw, workflows: list, hasMore: page * limit < (raw?.total ?? 0) };
    },
    get(workflowId, signal) {
      return http.request<StudioWorkflowDetail>('GET', wf(workflowId), { idempotent: true, signal });
    },
    async update(workflowId, patch, signal) {
      const raw = await http.request<{ workflow: StudioWorkflow }>('PATCH', wf(workflowId), { json: patch, idempotent: false, signal });
      return raw.workflow;
    },
    async move(workflowId, workflowFolderId, signal) {
      const raw = await http.request<{ workflow: StudioWorkflow }>('POST', `${wf(workflowId)}/move`, {
        json: { workflowFolderId: workflowFolderId ?? 'none' },
        idempotent: false,
        signal,
      });
      return raw.workflow;
    },
    async trash(workflowId, signal) {
      const raw = await http.request<{ workflow: StudioWorkflow }>('POST', `${wf(workflowId)}/trash`, { idempotent: false, signal });
      return raw.workflow;
    },
    async restore(workflowId, signal) {
      const raw = await http.request<{ workflow: StudioWorkflow }>('POST', `${wf(workflowId)}/restore`, { idempotent: false, signal });
      return raw.workflow;
    },
    delete(workflowId, signal) {
      return http.request('DELETE', wf(workflowId), { idempotent: false, signal });
    },
    batch(action, workflowIds, signal) {
      return http.request('POST', '/v1/studio/workflows/batch', { json: { action, workflowIds }, idempotent: false, signal });
    },
    emptyTrash(signal) {
      return http.request('POST', '/v1/studio/workflows/trash/empty', { idempotent: false, signal });
    },
  };

  const runs: StudioRunsNamespace = {
    async quote(workflowId, params = {}) {
      const raw = await http.request<{ quote: StudioQuote }>('POST', `${wf(workflowId)}/quote`, {
        json: { inputs: params.inputs, force: params.force },
        // A quote writes nothing and charges nothing: safe to retry.
        idempotent: true,
        signal: params.signal,
      });
      return raw.quote;
    },
    async run(workflowId, params = {}) {
      const raw = await http.request<{ run: StudioRun }>('POST', `${wf(workflowId)}/run`, {
        json: { inputs: params.inputs, force: params.force, revision: params.revision, maxCostUsd: params.maxCostUsd },
        idempotent: false,
        signal: params.signal,
      });
      return raw.run;
    },
    get: getRun,
    list(opts = {}) {
      return http.request<StudioRunPage>('GET', '/v1/studio/runs', {
        idempotent: true,
        signal: opts.signal,
        query: { workflowId: opts.workflowId, active: opts.active ? 'true' : undefined, limit: opts.limit, before: opts.before },
      });
    },
    async waitFor(runId, opts = {}) {
      const intervalMs = Math.max(500, opts.intervalMs ?? 3000);
      const timeoutMs = Math.max(1000, opts.timeoutMs ?? STUDIO_RUN_WAIT_TIMEOUT_MS);
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        if (opts.signal?.aborted) throw new ApiError('ABORTED', 0, 'Wait aborted.', { runId });
        const { run: r } = await getRun(runId, opts.signal);
        if (!r.active) return r;
        if (Date.now() + intervalMs >= deadline) {
          throw new TimeoutError(`Studio run ${runId} did not end within ${timeoutMs}ms (last status: ${r.status}).`, undefined, { runId });
        }
        await sleep(intervalMs, opts.signal);
      }
    },
    async cancel(runId, signal) {
      const raw = await http.request<{ run: StudioRun }>('POST', `${run(runId)}/cancel`, { idempotent: false, signal });
      return raw.run;
    },
    async resume(runId, opts = {}) {
      const raw = await http.request<{ run: StudioRun }>('POST', `${run(runId)}/resume`, {
        json: { maxCostUsd: opts.maxCostUsd },
        idempotent: false,
        signal: opts.signal,
      });
      return raw.run;
    },
  };

  const tasks: StudioTasksNamespace = {
    list(opts = {}) {
      return http.request<StudioTaskPage>('GET', '/v1/studio/tasks', { idempotent: true, signal: opts.signal, query: { workflowId: opts.workflowId } });
    },
    async get(taskId, signal) {
      const raw = await http.request<{ task: StudioTask }>('GET', task(taskId), { idempotent: true, signal });
      return raw.task;
    },
    async create(params, signal) {
      const raw = await http.request<{ task: StudioTask }>('POST', '/v1/studio/tasks', { json: params, idempotent: false, signal });
      return raw.task;
    },
    async update(taskId, patch, signal) {
      const raw = await http.request<{ task: StudioTask }>('PATCH', task(taskId), { json: patch, idempotent: false, signal });
      return raw.task;
    },
    delete(taskId, signal) {
      return http.request('DELETE', task(taskId), { idempotent: false, signal });
    },
  };

  return { workflows, runs, tasks, folders: createItemFolders(http, '/v1/studio/folders') };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const onAbort = () => { clearTimeout(t); resolve(); };
    const t = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}
