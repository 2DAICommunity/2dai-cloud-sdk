// Creations namespace — list/fetch your creations, browse the public feed,
// and organise your cloud drive (move, trash, restore, delete, publish,
// unpublish, like, reorder, batch, NSFW tooling).

import { ApiError } from './errors';
import { extractCreationId, flagParam, normalizeCreation, normalizeDownloadLink } from './internal';
import type { Http } from './http';
import type {
  BatchAction,
  BatchResult,
  Creation,
  CreationFilterOptions,
  CreationPage,
  CreationRef,
  DownloadLink,
  DownloadLinkOptions,
  FeedOptions,
  FeedPage,
  LikeResult,
  ListOptions,
  MoveTarget,
  NsfwExplanation,
  NsfwFlagResult,
  RandomOptions,
  RefScore,
} from './types';

export interface CreationsNamespace {
  /** A page of your creations. Modes (mutually exclusive): the default flat
   *  listing (`folderId` / `'root'`, `trashed`), an `activity` lens, a
   *  `smart` collection, or a `sharedFolderId`; plus the cross-cutting
   *  filters (`search`, `sort`, `ratioFilter`, `from`/`to`, `hideFiled`,
   *  `usedRef`, `likeFilter`, `mediaKind`, `blockNsfw`). Paginate with `nextBeforeDate` (newest-first only) or
   *  `page`. For a random pick use `random()` — `list` always returns a page. Scope `read`. 400
   *  `CONFLICTING_FILTERS` (two modes), `INVALID_FOLDER_ID`, `INVALID_USED_REF`, `INVALID_LIKE_FILTER`,
   *  `INVALID_MEDIA_KIND`, `UNKNOWN_ACTIVITY`, `UNKNOWN_SMART_COLLECTION`. */
  list(opts?: ListOptions): Promise<CreationPage>;
  /** ONE uniformly-sampled creation from the filtered collection (or null
   *  when the filter matches nothing). Same filters as `list`, no paging;
   *  images and videos only — the trash and `mediaKind: 'audio'` reject with
   *  400 `RANDOM_NOT_SUPPORTED`; 503 `RANDOM_DRAW_UNAVAILABLE` = try again. Scope `read`. */
  random(opts?: RandomOptions): Promise<Creation | null>;
  /** A page of the cross-user public feed, newest-published first. Non-owner
   *  rows hide prompts; `includeNsfw` opts into flagged rows. Scope `read`. */
  feed(opts?: FeedOptions): Promise<FeedPage>;
  /** Fetch a single creation you own (404 `CREATION_NOT_FOUND` otherwise). Scope `read`. */
  get(ref: CreationRef, signal?: AbortSignal): Promise<Creation>;
  /** A temporary link to the creation's file (no header needed, 3 downloads, 10 minutes — see `DownloadLink`): the
   *  way to hand an original to a person or to a tool that cannot send the API key. Scope `read`. Refusals: 404
   *  `CREATION_NOT_FOUND` (not yours, or no file), 403 `WATERMARK_NOT_ALLOWED_FOR_TIER`, 429
   *  `DOWNLOAD_LINK_RATE_LIMITED` (60 links an hour per key). */
  downloadLink(ref: CreationRef, opts?: DownloadLinkOptions): Promise<DownloadLink>;
  /** Byte-identical duplicate of a creation (images only). The copy gets its
   *  own CDN file, inherits the original's description/tags/moderation verdict
   *  (same bytes — nothing is re-scored), and lands private in the SAME
   *  folder as the original (`move` it afterwards if you want it elsewhere).
   *  Costs no credit; rides the upload tier + storage-quota gates.
   *  Clone chains are flattened: cloning a clone points at the ORIGINAL. Scope `manage`. Refusals:
   *  `CLONE_UNSUPPORTED_MEDIA`, `UPLOAD_NOT_ALLOWED_FOR_TIER`, `STORAGE_QUOTA_EXCEEDED`, `CREATION_NOT_FOUND`. */
  clone(ref: CreationRef, signal?: AbortSignal): Promise<Creation>;

  /** Move a creation into a folder, or to the drive root (`null` / `'root'`). `previousFolderId` (servers that send
   *  it) is where it was, to undo the move. Scope `manage`. */
  move(ref: CreationRef, target: MoveTarget, signal?: AbortSignal): Promise<{ creationId: string; folderId: string | null; previousFolderId?: string | null }>;
  /** Send a creation to trash (reversible; idempotent). 410 `ALREADY_DELETED`. Scope `manage`. */
  trash(ref: CreationRef, signal?: AbortSignal): Promise<{ creationId: string; trashed: boolean }>;
  /** Restore a creation from trash (idempotent). Scope `manage`. */
  restore(ref: CreationRef, signal?: AbortSignal): Promise<{ creationId: string; trashed: boolean }>;
  /** Permanently delete a creation. It must be trashed first (409 `NOT_IN_TRASH`). Scope `manage`. */
  delete(ref: CreationRef, signal?: AbortSignal): Promise<{ creationId: string; deleted: boolean }>;
  /** Publish a generated creation to the public feed (idempotent). 409 `CREATION_IN_TRASH`,
   *  `UPLOADED_NOT_PUBLISHABLE`, `NSFW_NOT_PUBLISHABLE`, `CLONE_NOT_PUBLISHABLE` (a copy of a creation that is not
   *  yours; server 2.15.7+) — `ValidationError`s. Scope `publish`. */
  publish(ref: CreationRef, signal?: AbortSignal): Promise<{ creationId: string; isPublicShared: boolean }>;
  /** Remove a creation from the public feed (idempotent). Scope `publish`. */
  unpublish(ref: CreationRef, signal?: AbortSignal): Promise<{ creationId: string; isPublicShared: boolean }>;

  /** IDEMPOTENT like SET (not a toggle — a retry can never double-toggle):
   *  `changed` is false when the state was already what you asked for.
   *  Any live creation is likeable; trashed/deleted rows answer 410. Scope `manage`. */
  like(ref: CreationRef, liked: boolean, signal?: AbortSignal): Promise<LikeResult>;
  /** Manually flag YOUR creation NSFW (safe → NSFW escalation; the reverse
   *  direction is not exposed here). Flips the CDN gate immediately. Scope `manage`. */
  flagNsfw(ref: CreationRef, signal?: AbortSignal): Promise<NsfwFlagResult>;
  /** Ask the vision LLM WHY a flagged creation was flagged. Cached on the
   *  row — the first call burns an LLM pass (hence the `generate` scope),
   *  repeats are free. 400 NOT_FLAGGED on clean rows; 503 = retry later. */
  explainNsfw(ref: CreationRef, signal?: AbortSignal): Promise<NsfwExplanation>;
  /** Vision-LLM quality score of a creation AS A FACE SHOT for `character-ref`
   *  (face lock). Cached on the row (first call burns an LLM pass — `generate` scope). */
  scoreFaceRef(ref: CreationRef, signal?: AbortSignal): Promise<RefScore>;
  /** Vision-LLM quality score of a creation AS A CHARACTER SHOT for `character-ref`
   *  (body, outfit, face coverage). Cached on the row (first call burns an LLM pass — `generate` scope). */
  scoreCharacterRef(ref: CreationRef, signal?: AbortSignal): Promise<RefScore>;
  /** Stamp the drag-reorder order: `creationIds[i]` gets sortIndex i (≤1000
   *  ids). Ids you don't own are silently skipped. Scope `manage`. */
  reorder(creationIds: string[], signal?: AbortSignal): Promise<{ reordered: number }>;
  /** Bulk trash / untrash / delete in ONE request (≤1000 ids, owner-only).
   *  Rows whose state doesn't fit the action are counted in `skipped` —
   *  `delete` requires rows already in trash. Scope `manage`. */
  batch(action: BatchAction, ids: string[], signal?: AbortSignal): Promise<BatchResult>;
}

export function createCreations(http: Http): CreationsNamespace {
  const idOf = (ref: CreationRef): string => {
    const id = extractCreationId(ref);
    if (!id) throw new ApiError('NO_CREATION_ID', 0, 'Could not resolve a creation id from the argument.');
    return id;
  };
  const enc = (ref: CreationRef) => encodeURIComponent(idOf(ref));

  /** The shared filter params of `list` / `random` → query record. */
  const filterQuery = (opts: CreationFilterOptions) => ({
    folderId: opts.folderId === 'root' ? '__root__' : opts.folderId,
    trashed: flagParam(opts.trashed, '1'),
    activity: opts.activity,
    smart: opts.smart,
    sharedFolderId: opts.sharedFolderId,
    groupId: opts.groupId,
    search: opts.search,
    sort: opts.sort,
    ratioFilter: opts.ratioFilter,
    from: opts.from,
    to: opts.to,
    hideFiled: flagParam(opts.hideFiled, '1'),
    usedRef: opts.usedRef !== undefined ? idOf(opts.usedRef) : undefined,
    likeFilter: opts.likeFilter,
    mediaKind: opts.mediaKind,
    blockNSFW: flagParam(opts.blockNsfw, '1'),
  });

  return {
    async list(opts: ListOptions = {}): Promise<CreationPage> {
      if ((opts as Record<string, unknown>).random) {
        throw new ApiError('RANDOM_NOT_SUPPORTED', 0, '`list` always returns a page — use `creations.random()` for a random pick.');
      }
      const raw = await http.request<any>('GET', '/v1/creations', {
        signal: opts.signal,
        query: {
          ...filterQuery(opts),
          limit: opts.limit,
          page: opts.page,
          beforeDate: opts.beforeDate,
        },
      });
      return {
        creations: Array.isArray(raw?.creations) ? raw.creations.map((c: any) => normalizeCreation(c, http.baseUrl)) : [],
        page: typeof raw?.page === 'number' ? raw.page : undefined,
        limit: typeof raw?.limit === 'number' ? raw.limit : undefined,
        count: typeof raw?.count === 'number' ? raw.count : undefined,
        nextBeforeDate: raw?.nextBeforeDate || undefined,
      };
    },

    async random(opts: RandomOptions = {}): Promise<Creation | null> {
      const raw = await http.request<{ creation: any }>('GET', '/v1/creations', {
        signal: opts.signal,
        query: { ...filterQuery(opts), random: '1' },
      });
      return raw?.creation ? normalizeCreation(raw.creation, http.baseUrl) : null;
    },

    async feed(opts: FeedOptions = {}): Promise<FeedPage> {
      const raw = await http.request<any>('GET', '/v1/feed', {
        signal: opts.signal,
        query: {
          limit: opts.limit,
          page: opts.page,
          includeNsfw: flagParam(opts.includeNsfw, '1'),
        },
      });
      return {
        creations: Array.isArray(raw?.creations) ? raw.creations.map((c: any) => normalizeCreation(c, http.baseUrl)) : [],
        page: raw?.page,
        limit: raw?.limit,
        hasMore: raw?.hasMore === true,
      };
    },

    async get(ref: CreationRef, signal?: AbortSignal): Promise<Creation> {
      const raw = await http.request<{ creation: any }>('GET', `/v1/creations/${enc(ref)}`, { signal });
      return normalizeCreation(raw.creation, http.baseUrl);
    },

    async downloadLink(ref: CreationRef, opts: DownloadLinkOptions = {}): Promise<DownloadLink> {
      const raw = await http.request<any>('POST', `/v1/creations/${enc(ref)}/download-link`, {
        json: opts.watermark === undefined ? {} : { watermark: opts.watermark },
        ...(opts.signal ? { signal: opts.signal } : {}),
      });
      return normalizeDownloadLink(raw, http.baseUrl);
    },

    async clone(ref: CreationRef, signal?: AbortSignal): Promise<Creation> {
      const raw = await http.request<{ creation: any }>('POST', `/v1/creations/${enc(ref)}/clone`, { signal });
      return normalizeCreation(raw.creation, http.baseUrl);
    },

    // async so an unresolvable-id throw surfaces as a rejected promise, not a
    // synchronous throw — callers can rely on `.catch()`.
    async move(ref, target, signal) {
      const folderId = target === 'root' ? '__root__' : target; // null stays null (detach)
      return http.request('POST', `/v1/creations/${enc(ref)}/move`, { json: { folderId }, signal });
    },

    async trash(ref, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/trash`, { signal });
    },

    async restore(ref, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/restore`, { signal });
    },

    async delete(ref, signal) {
      return http.request('DELETE', `/v1/creations/${enc(ref)}`, { signal });
    },

    async publish(ref, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/publish`, { signal });
    },

    async unpublish(ref, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/unpublish`, { signal });
    },

    async like(ref, liked, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/like`, { json: { liked }, signal });
    },

    async flagNsfw(ref, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/flag-nsfw`, { signal });
    },

    async explainNsfw(ref, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/explain-nsfw`, { signal });
    },

    async scoreFaceRef(ref, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/score-face-ref`, { signal });
    },

    async scoreCharacterRef(ref, signal) {
      return http.request('POST', `/v1/creations/${enc(ref)}/score-character-ref`, { signal });
    },

    async reorder(creationIds, signal) {
      return http.request('POST', '/v1/creations/reorder', { json: { creationIds }, signal });
    },

    async batch(action, ids, signal) {
      return http.request('POST', '/v1/creations/batch', { json: { action, ids }, signal });
    },
  };
}
