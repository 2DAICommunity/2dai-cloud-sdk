// TIXI chats — read and organise your conversations with TIXI. Needs the opt-in `chats` scope: with `read` to list
// and read, with `manage` to rename, file, trash, restore and delete. Nothing here writes a message, creates or
// branches a chat, or changes its mode / NSFW setting; a read writes nothing.

import { absoluteUrl, boolParam, flagParam } from './internal';
import { createItemFolders, type ChatFoldersNamespace } from './item-folders';
import type { Http } from './http';
import type { Chat, ChatListOptions, ChatPage, ChatPatch, ChatPurgeOptions, ChatReadOptions, ChatThread } from './types';

export interface ChatsNamespace {
  /** A page of your chats (newest activity first by default). NSFW chats are listed with `nsfw: true` unless
   *  `excludeNsfw`. Scope `chats` + `read`. */
  list(opts?: ChatListOptions): Promise<ChatPage>;
  /** One chat with a page of its messages (the latest by default; `before` / `from` to page), its references and its
   *  draft. A trashed chat can be read. Never an image: results carry `creationId` and `downloadUrl`. Scope `chats` +
   *  `read`. */
  get(chatId: string, opts?: ChatReadOptions): Promise<ChatThread>;
  /** Rename (cut at 80 characters) and/or (un)favourite. Works on a trashed chat. Scope `chats` + `manage`. */
  update(chatId: string, patch: ChatPatch, signal?: AbortSignal): Promise<Chat>;
  /** File the chat in a chat folder; `'none'` or `null` takes it out. 409 `CHAT_TRASHED` on a trashed chat. Scope
   *  `chats` + `manage`. */
  move(chatId: string, chatFolderId: string | null, signal?: AbortSignal): Promise<{ chat: Chat; previousChatFolderId: string | null }>;
  /** Send to the conversations trash (idempotent). 409 `TURN_IN_PROGRESS` while TIXI is replying. Scope `chats` +
   *  `manage`. */
  trash(chatId: string, signal?: AbortSignal): Promise<Chat>;
  /** Bring back from the trash, into its folder if it still exists (idempotent). Scope `chats` + `manage`. */
  restore(chatId: string, signal?: AbortSignal): Promise<Chat>;
  /** Delete for good — only a chat in the trash (409 `NOT_IN_TRASH` otherwise). Scope `chats` + `manage`. */
  delete(chatId: string, signal?: AbortSignal): Promise<{ chatId: string; deleted: true }>;
  /** Restore up to 200 chats of the trash. Scope `chats` + `manage`. */
  restoreMany(chatIds: string[], signal?: AbortSignal): Promise<{ restored: number; chats: Chat[] }>;
  /** Delete for good the listed trashed chats (1..200 ids) and/or those trashed more than `olderThanDays` (integer
   *  1..3650) ago, at most 500 per call. Scope `chats` + `manage`. */
  purge(opts: ChatPurgeOptions): Promise<{ deleted: number; chatIds: string[] }>;
  /** Delete for good every chat in the trash. Scope `chats` + `manage`. */
  emptyTrash(signal?: AbortSignal): Promise<{ deleted: number }>;
  /** Chat folders (list / create / reorder / update / delete). */
  readonly folders: ChatFoldersNamespace;
}

/** Results' `downloadUrl` come relative (`/cdn/file/<cdnId>`); the SDK makes them absolute, like `Creation.downloadUrl`. */
function absoluteResults(thread: ChatThread, baseUrl: string): ChatThread {
  for (const m of Array.isArray(thread?.messages) ? thread.messages : []) {
    for (const r of m?.card?.results ?? []) {
      if (r && typeof r.downloadUrl === 'string') r.downloadUrl = absoluteUrl(baseUrl, r.downloadUrl);
    }
  }
  return thread;
}

export function createChats(http: Http): ChatsNamespace {
  const path = (chatId: string) => `/v1/chats/${encodeURIComponent(chatId)}`;
  const chatOf = (p: Promise<{ chat: Chat }>) => p.then((r) => r.chat);
  return {
    async list(opts = {}) {
      const raw = await http.request<ChatPage>('GET', '/v1/chats', {
        signal: opts.signal,
        query: {
          search: opts.search,
          chatFolderId: opts.chatFolderId,
          favorite: boolParam(opts.favorite),
          mode: opts.mode,
          excludeNsfw: flagParam(opts.excludeNsfw, 'true'),
          trashed: flagParam(opts.trashed, 'true'),
          sort: opts.sort,
          limit: opts.limit,
          page: opts.page,
        },
      });
      return { ...raw, chats: Array.isArray(raw?.chats) ? raw.chats : [] };
    },
    async get(chatId, opts = {}) {
      const raw = await http.request<ChatThread>('GET', path(chatId), {
        signal: opts.signal,
        query: { before: opts.before, from: opts.from, limit: opts.limit, maxChars: opts.maxChars },
      });
      return absoluteResults(raw, http.baseUrl);
    },
    update: async (chatId, patch, signal) => chatOf(http.request('PATCH', path(chatId), { json: patch, signal })),
    move: async (chatId, chatFolderId, signal) =>
      http.request('POST', `${path(chatId)}/move`, { json: { chatFolderId: chatFolderId ?? 'none' }, signal }),
    trash: async (chatId, signal) => chatOf(http.request('POST', `${path(chatId)}/trash`, { signal })),
    restore: async (chatId, signal) => chatOf(http.request('POST', `${path(chatId)}/restore`, { signal })),
    delete: async (chatId, signal) => http.request('DELETE', path(chatId), { signal }),
    restoreMany: async (chatIds, signal) => http.request('POST', '/v1/chats/trash/restore', { json: { chatIds }, signal }),
    purge: async (opts) =>
      http.request('POST', '/v1/chats/trash/purge', { json: { chatIds: opts.chatIds, olderThanDays: opts.olderThanDays }, signal: opts.signal }),
    emptyTrash: async (signal) => http.request('POST', '/v1/chats/trash/empty', { signal }),
    folders: createItemFolders(http, '/v1/chats/folders'),
  };
}
