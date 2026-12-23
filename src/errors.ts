// Typed errors for the 2DAI API. Every failed request throws an `ApiError`
// (or a subclass) so callers can `catch` and branch on `err.code` or on the
// concrete class. `ApiError.from()` routes a server `{error: CODE}` body to the
// most specific subclass.

export interface ApiErrorBody {
  error?: string;
  message?: string;
  [key: string]: unknown;
}

/** Where the Terms of Use live: a relative `termsUrl` (`/terms`, older servers) is read on this site. */
const WEBSITE_URL = 'https://www.2dai.io';

/** A non-empty string, else undefined. */
const text = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
/** The strings of an array, else undefined. */
const texts = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);
/** A model channel name, else undefined. */
const channelOf = (v: unknown): 'default' | 'next' | undefined => (v === 'default' || v === 'next' ? v : undefined);

export class ApiError extends Error {
  /** Machine-readable server code, e.g. `INSUFFICIENT_CREDIT`. */
  readonly code: string;
  /** HTTP status, or 0 for client-side/network failures. */
  readonly httpStatus: number;
  /** The raw parsed error body (extra fields live here). */
  readonly details: ApiErrorBody;

  constructor(code: string, httpStatus: number, message: string, details: ApiErrorBody = {}) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  /** On a moderation refusal: the category of prohibited content the server named (`politics`, `graphic_harm`, …).
   *  Absent on other errors, on a refusal of NSFW content while NSFW is off, and when the category is unknown. The
   *  sentence to show is `message`. */
  get category(): string | undefined {
    return text(this.details.category);
  }

  /** On a moderation refusal: the absolute link to the 2DAI Terms of Use (`https://www.2dai.io/terms`), to show next
   *  to `message`. A relative link from an older server is resolved on www.2dai.io. Absent on other errors. */
  get termsUrl(): string | undefined {
    const t = typeof this.details.termsUrl === 'string' ? this.details.termsUrl.trim() : '';
    if (!t) return undefined;
    return /^https?:\/\//i.test(t) ? t : `${WEBSITE_URL}/${t.replace(/^\/+/, '')}`;
  }

  /** The generation this error is about, when there is one. Set on every error a waiting call
   *  (`generate.*({ wait: true })`, `queue.waitFor`) throws once the submit was accepted, and on 409
   *  `IDEMPOTENT_RETRY` (the first job of a duplicate submit; server 2.15.7+): the job exists and may be
   *  charged — collect it with `queue.waitFor(queueId)`, never submit it again. */
  get queueId(): string | undefined {
    const q = this.details.queueId;
    return typeof q === 'string' ? q : undefined;
  }

  /** Build the most specific error subclass from an HTTP status + body. */
  static from(httpStatus: number, body: ApiErrorBody | undefined): ApiError {
    const b: ApiErrorBody = body ?? {};
    const raw = typeof b.error === 'string' && b.error ? b.error : `HTTP_${httpStatus}`;
    // The file store's own busy replies reach /cdn/file verbatim as sentences: "Memory budget reached, retry shortly",
    // and "Video watermark failed, retry shortly" / "Image watermark failed, retry shortly" (Retry-After: 10, the wait
    // also in `details.details.retryAfterS`). Each gets a stable code; the body stays in `details`.
    const code = httpStatus !== 503 ? raw
      : /memory budget/i.test(raw) ? 'MEMORY_BUSY'
      : /watermark failed/i.test(raw) ? 'WATERMARK_BUSY'
      : raw;
    const msg = (typeof b.message === 'string' && b.message) ? b.message : messageForCode(code, httpStatus);

    switch (code) {
      case 'INVALID_API_KEY':
      case 'ACCOUNT_UNAVAILABLE':
        return new AuthError(code, httpStatus, msg, b);
      case 'MISSING_SCOPE':
        return new ScopeError(code, httpStatus, msg, b);
      case 'INSUFFICIENT_CREDIT':
        return new InsufficientCreditError(code, httpStatus, msg, b);
      case 'KEY_SPEND_LIMIT_REACHED':
        return new SpendLimitError(code, httpStatus, msg, b);
      case 'NSFW_REJECTED':
      case 'NSFW_REFS_BLOCKED':
        return new NsfwRejectedError(code, httpStatus, msg, b);
      case 'QUEUE_LIMIT_REACHED':
        return new QueueLimitError(code, httpStatus, msg, b);
      case 'QUEUE_ITEM_NOT_FOUND':
      case 'CREATION_NOT_FOUND':
      case 'NOT_FOUND':
      case 'KEY_NOT_FOUND':
        return new NotFoundError(code, httpStatus, msg, b);
      case 'INVALID_DURATION':
        return new DurationError(code, httpStatus, msg, b);
      case 'GENERATION_PAUSED':
        return new GenerationPausedError(code, httpStatus, msg, b);
      case 'KEY_POLICY_QUALITY':
        return new KeyPolicyQualityError(code, httpStatus, msg, b);
      case 'KEY_POLICY_DURATION':
        return new KeyPolicyDurationError(code, httpStatus, msg, b);
      case 'KEY_POLICY_FORBIDDEN':
        return new KeyPolicyForbiddenError(code, httpStatus, msg, b);
      case 'RUN_IN_PROGRESS':
        return new RunInProgressError(code, httpStatus, msg, b);
      case 'COST_ABOVE_MAX':
        return new CostAboveMaxError(code, httpStatus, msg, b);
      case 'FOLDER_GONE':
        return new FolderGoneError(code, httpStatus, msg, b);
      case 'TURN_IN_PROGRESS':
        return new TurnInProgressError(code, httpStatus, msg, b);
      case 'STUDIO_PAUSED':
        return new StudioPausedError(code, httpStatus, msg, b);
      case 'GRAPH_EDIT_NOT_ALLOWED':
        return new GraphEditNotAllowedError(code, httpStatus, msg, b);
      case 'UNSUPPORTED_FIELD':
        return new UnsupportedFieldError(code, httpStatus, msg, b);
    }
    // Every moderation refusal carries the Terms link, whatever its code.
    if (typeof b.termsUrl === 'string' && b.termsUrl.trim()) return new NsfwRejectedError(code, httpStatus, msg, b);
    if (code.includes('TIER')) return new TierError(code, httpStatus, msg, b);
    if (httpStatus === 429) return new RateLimitError(code, httpStatus, msg, b);
    // Code-less responses (e.g. the CDN gate replies with EMPTY bodies) route
    // by status so branch-on-class handling still works: 401 auth, 404 not
    // found, 403 generic forbidden — only genuine bad-input 4xx becomes
    // ValidationError.
    if (httpStatus === 401) return new AuthError(code, httpStatus, msg, b);
    if (httpStatus === 404) return new NotFoundError(code, httpStatus, msg, b);
    if (httpStatus === 403) return new ApiError(code, httpStatus, msg, b);
    if (httpStatus >= 400 && httpStatus < 500) return new ValidationError(code, httpStatus, msg, b);
    return new ApiError(code, httpStatus, msg, b);
  }
}

/** Bad or unusable credential — `INVALID_API_KEY`, `ACCOUNT_UNAVAILABLE`. */
export class AuthError extends ApiError {}

/** The key lacks the scope the endpoint needs — `MISSING_SCOPE`. */
export class ScopeError extends ApiError {
  /** The first scope the key lacks. */
  get requiredScope(): string | undefined { return this.details.requiredScope as string | undefined; }
  /** Every scope the route needs, e.g. `['chats', 'manage']`; `[requiredScope]` on a one-scope route (every route
   *  sends it from server 2.15.7). */
  get requiredScopes(): string[] | undefined {
    return texts(this.details.requiredScopes);
  }
  /** The scopes the key has. Scopes are fixed when a key is minted: a missing one means a new key. */
  get scopes(): string[] | undefined { return this.details.scopes as string[] | undefined; }
}

/** Not enough USD credit to run the generation — `INSUFFICIENT_CREDIT`. */
export class InsufficientCreditError extends ApiError {
  get costUsd(): number | undefined { return this.details.costUsd as number | undefined; }
  get creditUsd(): number | undefined { return this.details.creditUsd as number | undefined; }
  get deficitUsd(): number | undefined { return this.details.deficitUsd as number | undefined; }
}

/** The key hit its per-key spend cap — `KEY_SPEND_LIMIT_REACHED`.
 *  The account's main credit is unaffected; raise or remove the cap. */
export class SpendLimitError extends ApiError {
  get costUsd(): number | undefined { return this.details.costUsd as number | undefined; }
  get spentUsd(): number | undefined { return this.details.spentUsd as number | undefined; }
  get spendLimitUsd(): number | undefined { return this.details.spendLimitUsd as number | undefined; }
  /** What the key may still spend (a Studio run refused before it starts). */
  get headroomUsd(): number | undefined { return this.details.headroomUsd as number | undefined; }
}

/** The tier gates this tool/quality/duration — `*_NOT_ALLOWED_FOR_TIER`, `INSUFFICIENT_TIER`. The server names the
 *  first tier that opens what was asked (`requiredTier` key, `requiredTierName` label) and ships a ready sentence in
 *  `message`; `tool` / `quality` echo the gated option when the code carries one, and `family` / `channel` / `engine`
 *  say where the refusal happened (server ≥ 2.9.0). Nothing was charged. */
export class TierError extends ApiError {
  /** Tier key that opens the option (e.g. `tier2`), when the server knows one. */
  get requiredTier(): string | undefined { return this.details.requiredTier as string | undefined; }
  /** Tier label that opens the option (e.g. `Holder`), when the server knows one. */
  get requiredTierName(): string | undefined { return this.details.requiredTierName as string | undefined; }
  /** The gated tool on `TOOL_NOT_ALLOWED_FOR_TIER`: the family `'video'` / `'image'` when a generation channel is
   *  refused (server ≥ 2.9.0; `channel` and `engine` say which), else the tool id (`style-transfer`, …). Servers before
   *  2.9.0 sent `video-next` / `image-next` for the Gen8 engines. */
  get tool(): string | undefined { return this.details.tool as string | undefined; }
  /** The gated preset on `QUALITY_NOT_ALLOWED_FOR_TIER`. */
  get quality(): string | undefined { return this.details.quality as string | undefined; }
  /** `'video'` or `'image'`: the generation family refused, on `TOOL_NOT_ALLOWED_FOR_TIER`,
   *  `QUALITY_NOT_ALLOWED_FOR_TIER` and `INSUFFICIENT_TIER` (server ≥ 2.9.0). */
  get family(): 'video' | 'image' | undefined {
    const f = this.details.family;
    return f === 'video' || f === 'image' ? f : undefined;
  }
  /** The model channel the request was on (`'default'` / `'next'`), when the server sends it. */
  get channel(): 'default' | 'next' | undefined {
    return channelOf(this.details.channel);
  }
  /** The engine behind that channel (`'gen8'`, …), as `me().modelChannels` names it, when the server sends it. */
  get engine(): string | undefined {
    return text(this.details.engine);
  }
}

/** Content refused by the moderation pass — `NSFW_REJECTED` (a prompt or an upload), `NSFW_REFS_BLOCKED` (a reference
 *  image), and any other answer that carries the Terms link. Nothing was charged. `message` is the reason, one sentence
 *  per category that never repeats the prompt and ends with « See the Terms of Use. »; `category` names the prohibited
 *  category when the server knows it; `termsUrl` is the absolute Terms of Use link to show with it. */
export class NsfwRejectedError extends ApiError {
  get nsfwRate(): number | undefined { return this.details.nsfwRate as number | undefined; }
  /** On `NSFW_REFS_BLOCKED`: the reference creations that were refused. */
  get blockedCreationIds(): string[] | undefined {
    return texts(this.details.blockedCreationIds);
  }
}

/** Too many generations in flight — `QUEUE_LIMIT_REACHED`. Retry once some finish. */
export class QueueLimitError extends ApiError {
  get maxPending(): number | undefined { return this.details.maxPending as number | undefined; }
  get current(): number | undefined { return this.details.current as number | undefined; }
}

/** 404 — `QUEUE_ITEM_NOT_FOUND`, `CREATION_NOT_FOUND`. */
export class NotFoundError extends ApiError {}

/** 429 — too many requests. */
export class RateLimitError extends ApiError {}

/** Any other 4xx (bad input) — `INVALID_PROMPT`, `INVALID_STYLE`, `NO_FILE`, `VIDEO_MODEL_UNAVAILABLE` (a closed
 *  channel; the server's `message` says what to send instead), … */
export class ValidationError extends ApiError {}

/** 400 `INVALID_DURATION` — the clip length is not one the engine behind the channel renders (e.g. a retired 6 or 7 s).
 *  Nothing was charged. A `ValidationError`, so existing `instanceof ValidationError` checks still match. */
export class DurationError extends ValidationError {
  /** The lengths the channel accepts, in exact seconds (`me().videoDurations` adds the tier lock). */
  get allowed(): number[] | undefined {
    const a = this.details.allowed;
    return Array.isArray(a) ? a.filter((v): v is number => typeof v === 'number') : undefined;
  }
  /** The model channel the request was on (`'default'` / `'next'`), when the server sends it (server ≥ 2.9.0). */
  get channel(): 'default' | 'next' | undefined {
    return channelOf(this.details.channel);
  }
  /** The engine behind that channel (`'gen8'`, …), when the server sends it (server ≥ 2.9.0). */
  get engine(): string | undefined {
    return text(this.details.engine);
  }
}

/** 403 `KEY_POLICY_QUALITY` — the quality preset asked is above the ceiling of this request: the key's policy
 *  (`me().key.maxQuality` for images, `me().key.maxVideoQuality` for video) or the High cap of a bot. The account's
 *  tier may allow it; the key does not. Nothing was charged: submit at or under `maxQuality`, or use another key.
 *  A direct `ApiError` subclass (what this code was before), never a `ScopeError` or `TierError`. */
export class KeyPolicyQualityError extends ApiError {
  /** The highest preset id this request may submit for that `kind` (e.g. `normal`), when the server sends it. */
  get maxQuality(): string | undefined {
    return text(this.details.maxQuality);
  }
  /** Which ceiling refused the preset, `'image'` or `'video'`, when the server sends it. */
  get kind(): 'image' | 'video' | undefined {
    const k = this.details.kind;
    return k === 'image' || k === 'video' ? k : undefined;
  }
}

/** 403 `KEY_POLICY_DURATION` — the calling key's policy caps the clip length below the one asked. Nothing was
 *  charged: submit a `duration` at or under `maxVideoDurationSec` (an omitted `duration` is clamped by the server). */
export class KeyPolicyDurationError extends ApiError {
  /** The longest clip, in seconds, this key may submit, when the server sends it. */
  get maxVideoDurationSec(): number | undefined {
    const d = this.details.maxVideoDurationSec;
    return typeof d === 'number' && Number.isFinite(d) ? d : undefined;
  }
}

/** 503 `GENERATION_PAUSED` — the server froze new submits for a short maintenance (an engine switch). Nothing was
 *  charged or queued; `message` says when to come back. The SDK never retries a submit by itself: retry later. */
export class GenerationPausedError extends ApiError {}

/** The generation reached a terminal non-success state (`failed`/`cancelled`/`timeout`). */
export class GenerationFailedError extends ApiError {
  /** `detail` stays the server's internal outcome string (`CODE: detail`), as before; `outcome`
   *  adds its machine code and a human-readable message when the server sends them. */
  constructor(status: string, detail?: string, queueId?: string, outcome?: { errorCode?: string; errorMessage?: string }) {
    super('GENERATION_' + status.toUpperCase(), 0, detail || `Generation ${status}`, {
      status, queueId, errorCode: outcome?.errorCode, errorMessage: outcome?.errorMessage,
    });
  }
  get status(): string { return this.details.status as string; }
  /** Machine-readable outcome code (e.g. `NSFW_MAX_EXCEEDED`, `CAPACITY_FULL`) — branch on this. */
  get errorCode(): string | undefined { return this.details.errorCode as string | undefined; }
  /** Human-readable outcome to show a person. */
  get errorMessage(): string | undefined { return this.details.errorMessage as string | undefined; }
}

/** 403 `KEY_POLICY_FORBIDDEN` — a bot, community or partner key (a key with a policy) cannot reach TIXI chats,
 *  Studio or the `finance` routes, whatever its scopes (from server 2.15.7 a policy key without the `finance` scope
 *  gets this too, no longer `MISSING_SCOPE`). Use a personal key. */
export class KeyPolicyForbiddenError extends ApiError {}

/** 409 `RUN_IN_PROGRESS` — the workflow already has a live run: follow `runId` (`studio.runs.waitFor`). Nothing was
 *  charged. */
export class RunInProgressError extends ApiError {
  get runId(): string | undefined {
    return text(this.details.runId);
  }
}

/** 409 `COST_ABOVE_MAX` — the quote ceiling (`costUsd`) is above the run's `maxCostUsd`. Nothing was charged. */
export class CostAboveMaxError extends ApiError {
  get costUsd(): number | undefined { return this.details.costUsd as number | undefined; }
  get maxCostUsd(): number | undefined { return this.details.maxCostUsd as number | undefined; }
}

/** 409 `FOLDER_GONE` — a Save to collection box files into a deleted collection (or a task watches one). Fixed in the Studio editor
 *  (or, through a Collection box, by `inputs`); the API never edits a workflow. Nothing was charged. */
export class FolderGoneError extends ApiError {
  get boxId(): string | undefined { return this.details.boxId as string | undefined; }
  get boxIds(): string[] | undefined {
    return texts(this.details.boxIds);
  }
}

/** 409 `TURN_IN_PROGRESS` — TIXI is writing a reply in this chat; trash or delete it once the reply is done. */
export class TurnInProgressError extends ApiError {}

/** 503 `STUDIO_PAUSED` — Studio is switched off for a while (maintenance). Nothing was charged; try again later. */
export class StudioPausedError extends ApiError {
  get reason(): string | undefined { return this.details.reason as string | undefined; }
}

/** 400 `GRAPH_EDIT_NOT_ALLOWED` — the body carried a graph key (`graph`, `nodes`, `links`, … on a workflow PATCH, a
 *  quote, a run or a resume; also `revision` on a task). Workflows are edited only in the Studio editor; nothing was
 *  written. */
export class GraphEditNotAllowedError extends ValidationError {
  /** The refused key, when the server names it. */
  get field(): string | undefined { return this.details.field as string | undefined; }
}

/** 400 `UNSUPPORTED_FIELD` — the body holds a field the API never changes (a chat's `mode`, `nsfw`, `autoLaunch`,
 *  `thinking` (Extra Thinking), `pinned`). Nothing was written. */
export class UnsupportedFieldError extends ValidationError {
  get fields(): string[] | undefined {
    return texts(this.details.fields);
  }
}

/** A client-side wait deadline elapsed before the job reached a terminal state (`queueId` for a generation, `runId`
 *  for a Studio run), including when the server could not be read until then (network, 429, 5xx). The job keeps
 *  running and stays charged: collect it with `queue.waitFor` / `studio.runs.waitFor`, never submit it again. */
export class TimeoutError extends ApiError {
  constructor(message: string, queueId?: string, extra?: ApiErrorBody) {
    super('CLIENT_TIMEOUT', 0, message, { queueId, ...(extra ?? {}) });
  }
  /** The Studio run that was still going (`studio.runs.waitFor`). */
  get runId(): string | undefined { return this.details.runId as string | undefined; }
}

function messageForCode(code: string, status: number): string {
  const table: Record<string, string> = {
    INVALID_API_KEY: 'Invalid or revoked API key.',
    ACCOUNT_UNAVAILABLE: 'This account cannot use the API (banned, deleted, or terms not accepted).',
    MISSING_SCOPE: 'The API key is missing the scope required for this operation.',
    INSUFFICIENT_CREDIT: 'Not enough credit to run this generation.',
    KEY_SPEND_LIMIT_REACHED: 'This API key reached its spend cap.',
    NSFW_REJECTED: 'Content was rejected by the moderation pass.',
    NSFW_REFS_BLOCKED: 'One or more reference images were flagged NSFW.',
    QUEUE_LIMIT_REACHED: 'Too many generations are in progress. Wait for some to finish.',
    QUEUE_ITEM_NOT_FOUND: 'No such queue item.',
    CREATION_NOT_FOUND: 'No such creation.',
    KEY_POLICY_CHANNEL: 'This API key cannot submit to that model channel (see me().key.modelChannels).',
    KEY_POLICY_QUALITY: "This API key's policy caps the quality preset below the one asked (see maxQuality). Nothing was charged.",
    KEY_POLICY_DURATION: "This API key's policy caps the video length below the one asked (see maxVideoDurationSec). Nothing was charged.",
    IMAGE_MODEL_UNAVAILABLE: 'That image channel is closed on this server (see me().modelChannels). Nothing was charged.',
    VIDEO_MODEL_UNAVAILABLE: 'That video channel is closed on this server (see me().modelChannels). Nothing was charged.',
    INVALID_DURATION: 'That video length is not offered on this channel (see me().videoDurations). Nothing was charged.',
    GENERATION_PAUSED: 'Generation is paused for a short maintenance. Nothing was charged; try again in a few minutes.',
    MEMORY_BUSY: 'The file store is busy. Retry after the Retry-After delay (about 30 s).',
    WATERMARK_BUSY: 'The watermark could not be applied right now. The creation is fine and nothing was charged; retry after the Retry-After delay (about 10 s).',
    INVALID_LIKE_FILTER: "likeFilter must be 'liked' or 'unliked'.",
    INVALID_MEDIA_KIND: "mediaKind must be 'image', 'video' or 'audio'.",
    KEY_POLICY_FORBIDDEN: 'Bot, community and partner keys cannot reach TIXI chats, Studio or wallet data. Use a personal API key.',
    RUN_IN_PROGRESS: 'This workflow already has a live run (see runId). Nothing was charged.',
    COST_ABOVE_MAX: 'The run would cost more than maxCostUsd. Nothing was charged.',
    FOLDER_GONE: 'A collection this workflow uses was deleted. Pick another one in the Studio editor. Nothing was charged.',
    TURN_IN_PROGRESS: 'TIXI is writing a reply in this chat. Try again when it is done.',
    STUDIO_PAUSED: 'Studio is paused for a short while. Nothing was charged; try again later.',
    GRAPH_EDIT_NOT_ALLOWED: 'Workflows are edited only in the Studio editor. Nothing was written.',
    UNSUPPORTED_FIELD: 'The API never changes this field. Nothing was written.',
    AUTH_UNAVAILABLE: 'The key could not be checked right now. Retry after the Retry-After delay (about 5 s).',
    IDEMPOTENT_RETRY: 'This exact generation was just submitted; it was not charged twice.',
    NOT_PENDING: 'Only a queued generation can be cancelled; this one is already rendering or finished (see status).',
    KEY_POLICY_TOOL: "This API key's policy does not allow this tool.",
    CLONE_NOT_PUBLISHABLE: 'A copy of a creation that is not yours cannot be made public.',
    QUEUE_IDS_REQUIRED: 'Pass at least one queue id.',
    TOO_MANY_QUEUE_IDS: 'Too many queue ids in one call (see max).',
    INVALID_QUEUE_ID: 'A queue id is not valid (see queueId).',
    INVALID_COLOR: 'Unknown colour. Use violet, indigo, blue, sky, teal, green, amber, orange, pink or red.',
    ASSISTANT_DISABLED: 'TIXI is switched off on the server right now. Try again later.',
    CHAT_NOT_FOUND: 'No such chat on this account.',
    WORKFLOW_NOT_FOUND: 'No such workflow on this account.',
    RUN_NOT_FOUND: 'No such Studio run on this account.',
    SCHEDULE_NOT_FOUND: 'No such Studio task on this account.',
    NOT_IN_TRASH: 'Only an item in the trash can be deleted for good. Trash it first.',
  };
  return table[code] || `Request failed (${code}, HTTP ${status}).`;
}
