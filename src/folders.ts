// Folders namespace — list + CRUD the collections in your cloud drive.

import { flagParam, isAbortSignal, normalizeFolder } from './internal';
import type { Http } from './http';
import type {
  DeleteFolderOptions,
  Folder,
  FolderGroup,
  FolderGroupInput,
  FolderGroupListArg,
  FolderGroupListOptions,
  FolderGroupPatch,
  FolderInput,
  FolderListArg,
  FolderListOptions,
  FolderPage,
  FolderPatch,
} from './types';

/** Sidebar folder groups — the collapsible sections the studio's cloud drive
 *  organises collections into. Deleting a group only detaches its member
 *  folders; folders and creations are never deleted here. */
export interface FolderGroupsNamespace {
  /** Your groups, in the sidebar order (`index`) unless you pass `sort`. Also accepts a bare `AbortSignal` — the
   *  signature this method had before it took options. Scope `read`. */
  list(arg?: FolderGroupListArg): Promise<FolderGroup[]>;
  /** Create a group: a title (1..40 characters, 400 `INVALID_TITLE`), or `{ title, color }` (servers 2.15.7+; without a
   *  colour the next one of the rotation, 400 `INVALID_COLOR` outside the palette). Max 100 groups, 409
   *  `GROUP_LIMIT_REACHED`. Scope `manage`. */
  create(input: string | FolderGroupInput, signal?: AbortSignal): Promise<FolderGroup>;
  /** Rename a group. Scope `manage`. */
  rename(groupId: string, title: string, signal?: AbortSignal): Promise<FolderGroup>;
  /** Rename and / or recolour a group (servers 2.15.7+ for `color`). 400 `NO_UPDATES`, `INVALID_TITLE`,
   *  `INVALID_COLOR`. Scope `manage`. */
  update(groupId: string, patch: FolderGroupPatch, signal?: AbortSignal): Promise<FolderGroup>;
  /** Delete a group — member folders detach back to the drive root pane. Scope `manage`. */
  remove(groupId: string, signal?: AbortSignal): Promise<{ groupId: string; deleted: boolean }>;
}

export interface FoldersNamespace {
  /** A page of your folders (collections), newest first unless you pass `sort`;
   *  paginate with `nextBeforeDate`. Also accepts a bare `AbortSignal` — the
   *  signature this method had before it was paginated. Scope `read`. */
  list(arg?: FolderListArg): Promise<FolderPage>;
  /** Create a folder (title 1..40 characters, 400 `INVALID_TITLE`; max 500, 409 `FOLDER_LIMIT_REACHED`),
   *  optionally inside one of your sidebar groups (403 `INVALID_GROUP` when it is not yours). Scope `manage`. */
  create(input: FolderInput, signal?: AbortSignal): Promise<Folder>;
  /** Edit folder metadata: title, description, sidebar group (`groupId` —
   *  string to set, `null` to detach), poster (`posterCreationId` — string to
   *  pin, `null` to clear), and `isFavorite`. 400 `NO_UPDATES` on an empty patch, `FIXED_KIND_PROTECTED` on a
   *  system folder; 404 `NOT_FOUND`. Scope `manage`. */
  update(folderId: string, patch: FolderPatch, signal?: AbortSignal): Promise<Folder>;
  /** Delete a folder. By default its creations detach to the drive root; pass
   *  `{ trashContents: true }` to send them to trash instead. Studio tasks that watch or save into it are paused
   *  (`FOLDER_GONE`); no workflow is edited. Scope `manage`. */
  delete(folderId: string, opts?: DeleteFolderOptions): Promise<{ folderId: string; deleted: boolean }>;
  /** Sidebar folder groups (list / create / rename / remove). */
  readonly groups: FolderGroupsNamespace;
}

/** Accepts either calling convention without making callers care. */
function splitListArg(arg?: FolderListArg): FolderListOptions {
  if (!arg) return {};
  return isAbortSignal(arg) ? { signal: arg } : arg;
}

export function createFolders(http: Http): FoldersNamespace {
  const groupUpdate = async (groupId: string, json: FolderGroupPatch, signal?: AbortSignal): Promise<FolderGroup> =>
    (await http.request<{ group: FolderGroup }>('PATCH', `/v1/folder-groups/${encodeURIComponent(groupId)}`, { json, signal })).group;
  return {
    async list(arg?: FolderListArg): Promise<FolderPage> {
      const opts = splitListArg(arg);
      const raw = await http.request<any>('GET', '/v1/folders', {
        signal: opts.signal,
        query: { limit: opts.limit, beforeDate: opts.beforeDate, sort: opts.sort },
      });
      return {
        folders: Array.isArray(raw?.folders) ? raw.folders.map(normalizeFolder) : [],
        nextBeforeDate: raw?.nextBeforeDate || undefined,
      };
    },

    async create(input: FolderInput, signal?: AbortSignal): Promise<Folder> {
      const raw = await http.request<{ folder: any }>('POST', '/v1/folders', {
        json: { title: input.title, description: input.description, groupId: input.groupId },
        signal,
      });
      return normalizeFolder(raw.folder);
    },

    async update(folderId: string, patch: FolderPatch, signal?: AbortSignal): Promise<Folder> {
      const raw = await http.request<any>('PATCH', `/v1/folders/${encodeURIComponent(folderId)}`, {
        // `undefined` fields drop out at JSON.stringify; explicit `null` rides
        // through — that is the wire contract for detach (groupId) and clear
        // (posterCreationId).
        json: {
          title: patch.title,
          description: patch.description,
          groupId: patch.groupId,
          posterCreationId: patch.posterCreationId,
          isFavorite: patch.isFavorite,
        },
        signal,
      });
      // Current servers return { folder: <full view> }; older ones returned a
      // bare partial ack — accept both (normalizeFolder no longer fabricates
      // flags for fields a partial doesn't carry).
      return normalizeFolder(raw?.folder ?? raw);
    },

    async delete(folderId: string, opts: DeleteFolderOptions = {}): Promise<{ folderId: string; deleted: boolean }> {
      const raw = await http.request<any>('DELETE', `/v1/folders/${encodeURIComponent(folderId)}`, {
        query: { trashContents: flagParam(opts.trashContents, '1') },
        signal: opts.signal,
      });
      return { folderId: raw?.folderId ?? folderId, deleted: raw?.deleted === true };
    },

    groups: {
      async list(arg?: FolderGroupListArg): Promise<FolderGroup[]> {
        const opts: FolderGroupListOptions = !arg ? {} : isAbortSignal(arg) ? { signal: arg } : arg;
        const raw = await http.request<{ groups: FolderGroup[] }>('GET', '/v1/folder-groups', { signal: opts.signal, query: { sort: opts.sort } });
        return Array.isArray(raw?.groups) ? raw.groups : [];
      },

      async create(input: string | FolderGroupInput, signal?: AbortSignal): Promise<FolderGroup> {
        const json = typeof input === 'string' ? { title: input } : { title: input.title, color: input.color };
        const raw = await http.request<{ group: FolderGroup }>('POST', '/v1/folder-groups', { json, signal });
        return raw.group;
      },

      async rename(groupId: string, title: string, signal?: AbortSignal): Promise<FolderGroup> {
        return groupUpdate(groupId, { title }, signal);
      },

      async update(groupId: string, patch: FolderGroupPatch, signal?: AbortSignal): Promise<FolderGroup> {
        return groupUpdate(groupId, { title: patch.title, color: patch.color }, signal);
      },

      async remove(groupId: string, signal?: AbortSignal): Promise<{ groupId: string; deleted: boolean }> {
        return http.request('DELETE', `/v1/folder-groups/${encodeURIComponent(groupId)}`, { signal });
      },
    },
  };
}
