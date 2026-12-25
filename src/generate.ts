// Generation namespace. Each method submits to the async queue; by default it
// waits to completion and returns the finished creation. Pass `{ wait: false }`
// to get the queue ticket immediately and poll yourself.

import { ApiError, GenerationFailedError } from './errors';
import { extractCreationId, normalizeCreation, resolveDims } from './internal';
import { pollQueue, VIDEO_WAIT_TIMEOUT_MS } from './queue';
import type { Http } from './http';
import type {
  ArtisticStyleParams,
  Creation,
  CreationRef,
  GenerationResult,
  ImageParams,
  QueueState,
  QueueTicket,
  RefParams,
  SimilarOptions,
  SubmitOptions,
  VideoParams,
  WallpaperParams,
} from './types';

/** Every method submits one generation (`POST /v1/generate/*`, scope `generate`), charged when the server accepts it,
 *  and by default waits for it — the wait reads `GET /v1/queue/:id` and `GET /v1/creations/:id`, so it needs `read`
 *  too. `{ wait: false }` returns the ticket alone. A submit is never retried by the SDK. Once it is accepted, every
 *  error carries the ticket's `queueId` (`err.queueId`): collect the job with `queue.waitFor`, never submit it again.
 *  A duplicate submit (same `clientToken`, or the same body within ~5 s) answers 409 `IDEMPOTENT_RETRY` with the
 *  first job's `queueId` (servers 2.15.7+). A waiting call that sent its own `clientToken` follows that job, charged
 *  once; without one it throws, like `wait: false`: the `ValidationError` carries the first job (`err.queueId`).
 *  Several identical generations at once need a distinct `clientToken` each.
 *  Refusals before any charge: `ValidationError`, `TierError`, `InsufficientCreditError`, `SpendLimitError`,
 *  `NsfwRejectedError`, `QueueLimitError`, `KeyPolicyQualityError`, `KeyPolicyDurationError`,
 *  `GenerationPausedError`. */
export interface GenerateNamespace {
  /** Text to image (`POST /v1/generate/image`) on the image channel `imageModel` (default `'default'`). */
  image(params: ImageParams, opts?: SubmitOptions & { wait?: true }): Promise<GenerationResult>;
  image(params: ImageParams, opts: SubmitOptions & { wait: false }): Promise<QueueTicket>;
  /** A reference tool (`POST /v1/generate/image-with-refs`): `character-ref`, `style-transfer` or `smart-edit`.
   *  400 `INVALID_TOOL`, `REFS_REQUIRED` (every tool but `character-ref`) or `TOO_MANY_REFS` before any charge. */
  imageWithRefs(params: RefParams, opts?: SubmitOptions & { wait?: true }): Promise<GenerationResult>;
  imageWithRefs(params: RefParams, opts: SubmitOptions & { wait: false }): Promise<QueueTicket>;
  /** Image to video (`POST /v1/generate/video`) from a first frame, on the video channel `videoModel`. Waits 60 min
   *  by default. 400 `INPUT_CREATION_REQUIRED` without a first frame, `TOO_MANY_REFS` past the engine's cap,
   *  `INVALID_DURATION` (`DurationError`) for a length the channel does not render. */
  video(params: VideoParams, opts?: SubmitOptions & { wait?: true }): Promise<GenerationResult>;
  video(params: VideoParams, opts: SubmitOptions & { wait: false }): Promise<QueueTicket>;
  /** Artist Painter: paint your subject as a new work in a curated
   *  artistic style — your prompt and up to 6 optional subject refs are
   *  rendered in the chosen style; `artisticStyleId` comes from
   *  `artisticStyles.list()` or stays `'auto'` to let the server pick the
   *  best match. Billed like style-transfer. */
  artisticStyle(params: ArtisticStyleParams, opts?: SubmitOptions & { wait?: true }): Promise<GenerationResult>;
  artisticStyle(params: ArtisticStyleParams, opts: SubmitOptions & { wait: false }): Promise<QueueTicket>;
  /** Wallpaper-resize: expand a stored creation into a target `dimension`
   *  (which drives pricing). An unknown id is refused before any charge:
   *  400 `INVALID_DIMENSION`, with `message` and `allowed` (the accepted ids).
   *  Quality is forced to Ultra server-side, same as the studio's tool. */
  wallpaper(params: WallpaperParams, opts?: SubmitOptions & { wait?: true }): Promise<GenerationResult>;
  wallpaper(params: WallpaperParams, opts: SubmitOptions & { wait: false }): Promise<QueueTicket>;
  /** Re-run a stored creation ("Generate Similar"): the SERVER re-derives the
   *  original tool's parameters from the stored row — prompt, style, quality,
   *  dimensions, references — and submits a fresh generation at the usual
   *  price. Works for image, ref-tool, edit and video rows; wallpaper-resize
   *  rows and raw uploads can't be re-derived and reject with a 400
   *  `ValidationError` (`REGEN_UNSUPPORTED_TOOL`, `REGEN_MISSING_PROMPT`, `REGEN_MISSING_SOURCE`); a trashed source
   *  is 400 `CREATION_UNAVAILABLE`, another account's 404 `CREATION_NOT_FOUND`. A clip waits 60 min by default.
   *  `clientToken` works as on the other methods (servers 2.15.7+): a retry with the same token is not charged again. */
  similar(ref: CreationRef, opts?: SimilarOptions & { wait?: true }): Promise<GenerationResult>;
  similar(ref: CreationRef, opts: SimilarOptions & { wait: false }): Promise<QueueTicket>;
}

export function createGenerate(http: Http): GenerateNamespace {
  const ns = {
    image: (params: ImageParams, opts?: SubmitOptions) => submit(http, '/v1/generate/image', {
      prompt: params.prompt,
      // Image channel — the server resolves the engine behind it, the tier gate and that engine's reference cap.
      imageModel: params.imageModel,
      style: params.style,
      quality: params.quality,
      ...resolveDims(params),
      negativePrompt: params.negativePrompt,
      enhanced: params.enhanced,
      allowNSFW: params.allowNSFW,
      refCreationIds: params.refCreationIds,
      clientToken: params.clientToken,
      telegramUser: params.telegramUser,
    }, opts),

    imageWithRefs: (params: RefParams, opts?: SubmitOptions) => submit(http, '/v1/generate/image-with-refs', {
      tool: params.tool,
      prompt: params.prompt,
      refCreationIds: params.refCreationIds,
      quality: params.quality,
      ...resolveDims(params),
      allowNSFW: params.allowNSFW,
      extractionDirective: params.extractionDirective,
      clientToken: params.clientToken,
      telegramUser: params.telegramUser,
    }, opts),

    wallpaper: (params: WallpaperParams, opts?: SubmitOptions) => submit(http, '/v1/generate/wallpaper', {
      inputCreationId: params.inputCreationId,
      dimension: params.dimension,
      refCreationIds: params.refCreationIds,
      prompt: params.prompt,
      allowNSFW: params.allowNSFW,
      clientToken: params.clientToken,
      telegramUser: params.telegramUser,
    }, opts),

    video: (params: VideoParams, opts?: SubmitOptions) => {
      const refs = Array.isArray(params.refCreationIds) ? params.refCreationIds.filter(Boolean) : [];
      // No first frame: send the body as before so the server answers 400 INPUT_CREATION_REQUIRED, rather than let
      // the first reference become the frame.
      const hasFrame = typeof params.inputCreationId === 'string' && params.inputCreationId.trim() !== '';
      return submit(http, '/v1/generate/video', {
        prompt: params.prompt,
        // References and ratio go out on every channel: the server keeps what the engine behind the channel takes.
        ...(hasFrame && refs.length ? { inputCreationIds: [params.inputCreationId, ...refs] } : { inputCreationId: params.inputCreationId }),
        videoModel: params.videoModel,
        aspectRatio: params.aspectRatio,
        duration: params.duration,
        quality: params.quality,
        style: params.style,
        enhanced: params.enhanced,
        // Audio reference — the server refuses it when the engine behind the channel renders no sound.
        ...(params.audioCreationId ? { audioCreationId: params.audioCreationId, audioUse: params.audioUse === 'voice' ? 'voice' : 'music' } : {}),
        allowNSFW: params.allowNSFW,
        clientToken: params.clientToken,
        telegramUser: params.telegramUser,
      }, opts, { defaultTimeoutMs: VIDEO_WAIT_TIMEOUT_MS });
    },

    artisticStyle: (params: ArtisticStyleParams, opts?: SubmitOptions) => submit(http, '/v1/generate/artistic-style', {
      prompt: params.prompt,
      artisticStyleId: params.artisticStyleId ?? 'auto',
      refCreationIds: params.refCreationIds,
      quality: params.quality,
      ...resolveDims(params),
      allowNSFW: params.allowNSFW,
      clientToken: params.clientToken,
      telegramUser: params.telegramUser,
    }, opts),

    similar: (ref: CreationRef, opts?: SimilarOptions) => {
      const creationId = extractCreationId(ref);
      if (!creationId) {
        return Promise.reject(new ApiError('NO_CREATION_ID', 0, 'Could not resolve a creation id from the argument.'));
      }
      // The server derives the rest of the body from the stored row. The kind of the source is only known once the
      // queue answers: a video job (it carries `videoModel`) waits 60 min.
      return submit(http, '/v1/generate/similar', { creationId, clientToken: opts?.clientToken, telegramUser: opts?.telegramUser }, opts, {
        videoTimeoutMs: VIDEO_WAIT_TIMEOUT_MS,
      });
    },
  };
  return ns as GenerateNamespace;
}

/** POST a submit body (never retried by the transport: it may charge), then either return the ticket
 *  (`wait: false`) or wait for a terminal state and enrich it into a GenerationResult.
 *
 *  No clientToken is minted here: the server only honours a hex `[0-9a-f]{1,64}` token and otherwise derives its
 *  own 5 s hash of the body (prompt, settings, source, refs, audio), so an identical immediate retry is
 *  de-duplicated either way. `undefined` fields drop out at JSON.stringify. A duplicate answers 409
 *  `IDEMPOTENT_RETRY` with the first job's `queueId` (servers 2.15.7+): a waiting call follows that job, charged once,
 *  only when the caller sent its own `clientToken` — the server's own match could be another request of the caller.
 *
 *  Waiting: without `opts.timeoutMs`, `defaultTimeoutMs` (a video) or 15 min; `videoTimeoutMs` raises it once the
 *  queue reports a clip. Every error past the submit carries the ticket's `queueId` (see `waitUntil`). */
async function submit(
  http: Http,
  path: string,
  body: Record<string, unknown>,
  opts: SubmitOptions = {},
  wait: { defaultTimeoutMs?: number; videoTimeoutMs?: number } = {},
): Promise<GenerationResult | QueueTicket> {
  let ticket: QueueTicket;
  let followed = false;
  try {
    ticket = await http.request<QueueTicket>('POST', path, { json: body, signal: opts.signal });
  } catch (err) {
    const ownToken = typeof body['clientToken'] === 'string' && body['clientToken'] !== '';
    if (opts.wait === false || !ownToken || !(err instanceof ApiError) || err.code !== 'IDEMPOTENT_RETRY' || !err.queueId) throw err;
    ticket = { queueId: err.queueId, status: 'pending' };
    followed = true;
  }
  if (opts.wait === false) return ticket;

  const custom = opts.timeoutMs !== undefined;
  const terminal = await pollQueue(http, ticket.queueId, {
    intervalMs: opts.intervalMs,
    timeoutMs: custom ? opts.timeoutMs : wait.defaultTimeoutMs,
    signal: opts.signal,
    videoTimeoutMs: custom ? undefined : wait.videoTimeoutMs,
  });
  if (terminal.status !== 'completed') {
    throw new GenerationFailedError(terminal.status, terminal.error, ticket.queueId, {
      errorCode: terminal.errorCode, errorMessage: terminal.errorMessage,
    });
  }
  // A followed duplicate has no ticket of its own: its price and preset are the first job's.
  return enrich(http, followed ? { ...ticket, costUsd: terminal.costUsd, quality: terminal.quality } : ticket, terminal);
}

/** Turn a completed queue state into a full GenerationResult with the creation row (width/height/prompt): the one
 *  the queue state carries (servers 2.15.7+), else fetched. Best-effort: falls back to the queue-derived fields if
 *  the creation fetch fails. */
async function enrich(http: Http, ticket: QueueTicket, terminal: QueueState): Promise<GenerationResult> {
  const base = {
    queueId: ticket.queueId,
    costUsd: ticket.costUsd,
    quality: ticket.quality,
    creationId: terminal.creationId || '',
    cdnId: terminal.cdnId,
    downloadUrl: terminal.downloadUrl,
  };
  const withRow = (c: Creation): GenerationResult => ({ ...c, ...base, cdnId: c.cdnId ?? base.cdnId, downloadUrl: c.downloadUrl ?? base.downloadUrl });
  if (terminal.creation) return withRow(terminal.creation);
  if (terminal.creationId) {
    try {
      const res = await http.request<{ creation: any }>('GET', `/v1/creations/${encodeURIComponent(terminal.creationId)}`);
      return withRow(normalizeCreation(res.creation, http.baseUrl));
    } catch {
      /* fall through to the queue-derived result */
    }
  }
  return base as GenerationResult;
}
