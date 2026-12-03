// Chat folders and Studio folders — one contract, two kinds. They organise TIXI chats and Studio workflows; they are
// not Cloud collections (`folders`). Reads need `chats` / `studio` + `read`, writes `chats` / `studio` + `manage`.

import type { Http } from './http';
import type {
  ChatFolder,
  ChatFolderDeleteResult,
  ItemFolderDeleteOptions,
  ItemFolderInput,
  ItemFolderPatch,
  WorkflowFolder,
  WorkflowFolderDeleteResult,
} from './types';

export interface ItemFoldersNamespace<F, D> {
  /** Your folders, in the manual order. At most `max` (100) per kind. */
  list(signal?: AbortSignal): Promise<{ folders: F[]; max: number }>;
  /** Create a folder (goes last). 409 `TOO_MANY_FOLDERS` past 100. */
  create(input: ItemFolderInput, signal?: AbortSignal): Promise<F>;
  /** The listed folders come first, in that order; the others follow. Unknown ids are ignored. */
  reorder(ids: string[], signal?: AbortSignal): Promise<F[]>;
  /** Rename, recolour or move one folder. */
  update(id: string, patch: ItemFolderPatch, signal?: AbortSignal): Promise<F>;
  /** Delete a folder. Its items go back to « no folder » (`items: 'keep'`, the default), or to their trash first
   *  (`items: 'trash'`), restorable. */
  delete(id: string, opts?: ItemFolderDeleteOptions): Promise<D>;
}

export type ChatFoldersNamespace = ItemFoldersNamespace<ChatFolder, ChatFolderDeleteResult>;
export type WorkflowFoldersNamespace = ItemFoldersNamespace<WorkflowFolder, WorkflowFolderDeleteResult>;

export function createItemFolders<F, D>(http: Http, base: '/v1/chats/folders' | '/v1/studio/folders'): ItemFoldersNamespace<F, D> {
  const orderKey = base === '/v1/chats/folders' ? 'chatFolderIds' : 'workflowFolderIds';
  const path = (id: string) => `${base}/${encodeURIComponent(id)}`;
  return {
    async list(signal) {
      const raw = await http.request<any>('GET', base, { idempotent: true, signal });
      return { folders: Array.isArray(raw?.folders) ? raw.folders : [], max: typeof raw?.max === 'number' ? raw.max : 100 };
    },
    async create(input, signal) {
      const raw = await http.request<{ folder: F }>('POST', base, { json: { title: input.title, color: input.color }, idempotent: false, signal });
      return raw.folder;
    },
    async reorder(ids, signal) {
      const raw = await http.request<{ folders: F[] }>('POST', `${base}/order`, { json: { [orderKey]: ids }, idempotent: false, signal });
      return Array.isArray(raw?.folders) ? raw.folders : [];
    },
    async update(id, patch, signal) {
      const raw = await http.request<{ folder: F }>('PATCH', path(id), { json: patch, idempotent: false, signal });
      return raw.folder;
    },
    delete(id, opts) {
      return http.request<D>('DELETE', path(id), { query: { items: opts?.items }, idempotent: false, signal: opts?.signal });
    },
  };
}
