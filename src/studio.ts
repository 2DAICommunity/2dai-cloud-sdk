// AI Pro Studio — look at, organise, run and schedule your existing workflows. Needs the opt-in `studio` scope:
// with `read` to look and quote, `manage` to organise, `generate` to run and to turn tasks on (it spends). Nothing
// here creates, duplicates or edits a workflow graph, and the raw graph is never sent.

import { boolParam, flagParam } from './internal';
import { createItemFolders, type WorkflowFoldersNamespace } from './item-folders';
import { waitUntil } from './wait';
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
   *  min, then `TimeoutError` (with `runId`) while the run keeps going. A read that fails for a moment (network, 429,
   *  5xx) is retried at the next tick. Scope `studio` + `read`. */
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

export function createStudio(http: Http): StudioNamespace {
  const wf = (id: string) => `/v1/studio/workflows/${encodeURIComponent(id)}`;
  const run = (id: string) => `/v1/studio/runs/${encodeURIComponent(id)}`;
  const task = (id: string) => `/v1/studio/tasks/${encodeURIComponent(id)}`;
  const workflowOf = (p: Promise<{ workflow: StudioWorkflow }>) => p.then((r) => r.workflow);
  const runOf = (p: Promise<{ run: StudioRun }>) => p.then((r) => r.run);
  const taskOf = (p: Promise<{ task: StudioTask }>) => p.then((r) => r.task);

  const getRun = (runId: string, signal?: AbortSignal) => http.request<StudioRunRead>('GET', run(runId), { signal });

  const workflows: StudioWorkflowsNamespace = {
    async list(opts = {}) {
      const raw = await http.request<Omit<StudioWorkflowPage, 'hasMore'>>('GET', '/v1/studio/workflows', {
        signal: opts.signal,
        query: {
          workflowFolderId: opts.workflowFolderId,
          favorite: boolParam(opts.favorite),
          q: opts.search,
          sort: opts.sort,
          trashed: flagParam(opts.trashed, 'true'),
          limit: opts.limit,
          page: opts.page,
        },
      });
      const list = Array.isArray(raw?.workflows) ? raw.workflows : [];
      const page = raw?.page ?? 1;
      const limit = raw?.limit ?? list.length;
      return { ...raw, workflows: list, hasMore: page * limit < (raw?.total ?? 0) };
    },
    get: async (workflowId, signal) => http.request<StudioWorkflowDetail>('GET', wf(workflowId), { signal }),
    update: async (workflowId, patch, signal) => workflowOf(http.request('PATCH', wf(workflowId), { json: patch, signal })),
    move: async (workflowId, workflowFolderId, signal) =>
      workflowOf(http.request('POST', `${wf(workflowId)}/move`, { json: { workflowFolderId: workflowFolderId ?? 'none' }, signal })),
    trash: async (workflowId, signal) => workflowOf(http.request('POST', `${wf(workflowId)}/trash`, { signal })),
    restore: async (workflowId, signal) => workflowOf(http.request('POST', `${wf(workflowId)}/restore`, { signal })),
    delete: async (workflowId, signal) => http.request('DELETE', wf(workflowId), { signal }),
    batch: async (action, workflowIds, signal) => http.request('POST', '/v1/studio/workflows/batch', { json: { action, workflowIds }, signal }),
    emptyTrash: async (signal) => http.request('POST', '/v1/studio/workflows/trash/empty', { signal }),
  };

  const runs: StudioRunsNamespace = {
    quote: async (workflowId, params = {}) =>
      http.request<{ quote: StudioQuote }>('POST', `${wf(workflowId)}/quote`, {
        json: { inputs: params.inputs, force: params.force },
        // A quote writes nothing and charges nothing: safe to retry.
        idempotent: true,
        signal: params.signal,
      }).then((r) => r.quote),
    run: async (workflowId, params = {}) =>
      runOf(http.request('POST', `${wf(workflowId)}/run`, {
        json: { inputs: params.inputs, force: params.force, revision: params.revision, maxCostUsd: params.maxCostUsd },
        signal: params.signal,
      })),
    get: async (runId, signal) => getRun(runId, signal),
    list: async (opts = {}) =>
      http.request<StudioRunPage>('GET', '/v1/studio/runs', {
        signal: opts.signal,
        query: { workflowId: opts.workflowId, active: flagParam(opts.active, 'true'), limit: opts.limit, before: opts.before },
      }),
    waitFor: async (runId, opts = {}) =>
      waitUntil<StudioRun>({
        read: (signal) => getRun(runId, signal).then((r) => r.run),
        ended: (r) => !r.active,
        intervalMs: Math.max(500, opts.intervalMs ?? 3000),
        timeoutMs: Math.max(1000, opts.timeoutMs ?? STUDIO_RUN_WAIT_TIMEOUT_MS),
        signal: opts.signal,
        ids: { runId },
        timeoutMessage: (ms, last, failed) =>
          `Studio run ${runId} did not end within ${ms}ms (last status: ${last?.status ?? 'unknown'}).`
          + (failed ? ` The last status read failed (${failed.code}).` : ''),
      }),
    cancel: async (runId, signal) => runOf(http.request('POST', `${run(runId)}/cancel`, { signal })),
    resume: async (runId, opts = {}) =>
      runOf(http.request('POST', `${run(runId)}/resume`, { json: { maxCostUsd: opts.maxCostUsd }, signal: opts.signal })),
  };

  const tasks: StudioTasksNamespace = {
    list: async (opts = {}) => http.request<StudioTaskPage>('GET', '/v1/studio/tasks', { signal: opts.signal, query: { workflowId: opts.workflowId } }),
    get: async (taskId, signal) => taskOf(http.request('GET', task(taskId), { signal })),
    create: async (params, signal) => taskOf(http.request('POST', '/v1/studio/tasks', { json: params, signal })),
    update: async (taskId, patch, signal) => taskOf(http.request('PATCH', task(taskId), { json: patch, signal })),
    delete: async (taskId, signal) => http.request('DELETE', task(taskId), { signal }),
  };

  return { workflows, runs, tasks, folders: createItemFolders(http, '/v1/studio/folders') };
}
