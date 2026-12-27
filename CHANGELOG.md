# Changelog

## 3.10.0 (2026-12-27)

Temporary download links (server ≥ 2.18.6).

- **`creations.downloadLink(ref, { watermark? })`** and **`cdn.downloadLink(cdnRef, { watermark? })`** return a
  `DownloadLink`: an absolute `url` that needs **no header**, valid for **3 downloads within 10 minutes**, for one file
  the key's account owns, shares or reaches as staff. Hand it to a person (a click downloads the original) or fetch it
  from a tool that cannot send the API key. Every download re-checks the key, the account and the file; after the 3rd
  download or the 10 minutes the link answers 410 — ask a new one. Scope `read`.
- Watermark on by default; `watermark: false` needs the tier's `canDisableWatermark` (Holder and up), else 403
  `WATERMARK_NOT_ALLOWED_FOR_TIER` (`TierError`). Sound files are never stamped.
- At most 60 links an hour per key: 429 `DOWNLOAD_LINK_RATE_LIMITED` (`RateLimitError`). 404 `CREATION_NOT_FOUND` /
  `FILE_NOT_FOUND` for a file that is not the account's (someone else's public file needs no link: `cdn.url`).

## 3.9.1 (2026-12-26)

Docs only, no API or behaviour change.

- **Every Gen8 video clip now comes out at 48 fps** (2DAI API 2.18.5: frame generation on every preset, not only on
  `max`, `ultra` and `ultimate`). `me().channels.video.*.outputFps` and each `QualityPreset.outputFps` say 48; the README
  and the type comments say so. Clips made before 2026-12-26 below `max` stay 24 fps.
- `stats.top()` → `TopRef.suggestedConfig.frameInterpolation` is `true` for clips made in High FPS (set by the preset;
  `generate.video` still never sends it).

## 3.9.0 (2026-12-25)

More patient waits, no API change.

- **Default wait deadlines raised** for the callers that set no `timeoutMs`: a video job (`generate.video`, `similar`
  or `queue.waitFor` of a clip) now waits **60 min** (was 20), any other generation **15 min** (was 5), and
  `studio.runs.waitFor` **60 min** (was 30). A long two-pass clip renders for 20 min and more (an Ultimate 17 s took
  21 min), and any render may first wait up to 10 min for a free GPU: with the old deadlines a render that then
  succeeded threw `TimeoutError` (`CLIENT_TIMEOUT`) on the client. An explicit `timeoutMs` still wins, and a
  `TimeoutError` still never cancels the job — collect it with `queue.waitFor(queueId)`.

## 3.8.3 (2026-12-24)

Small fixes, no breaking change.

- **`WATERMARK_BUSY`**: a download whose watermark cannot be applied right now (HTTP 503, `Retry-After: 10`, body
  `{ "error": "Video watermark failed, retry shortly", "details": { "retryAfterS": 10 } }`, or « Image watermark
  failed, retry shortly ») now throws an `ApiError` with the stable code `WATERMARK_BUSY` and a default message,
  like `MEMORY_BUSY` for a busy file store. Before, `err.code` was the server's sentence. The body stays in
  `err.details` (`err.details.details.retryAfterS`). As before, a download is a read: the SDK retries it by itself,
  waiting the `Retry-After`, and throws only when every retry failed; the creation is fine and nothing was charged.
- **`StyleInfo` is exported** (the rows of `me().styles`, since 3.8.0).
- **`QualityPreset.outputFps`**: each video preset of `me()` now says the frame rate its clips come out at — 24, or
  48 on `max`, `ultra` and `ultimate`, whose second pass doubles the frames (the creation's `fps` says the same).
  Image presets have none; the channel's `outputFps` stays the single-pass rate.
- The `NO_FETCH` message says Node 22+, as `engines` requires.
- Doc comments: `UnsupportedFieldError` lists `thinking` (Extra Thinking) among the chat fields the API never changes;
  `RefParams.refCreationIds` describes the keys that may send a `character-ref` without references in neutral
  words; `uploads.image` / `uploads.audio` list the new 503 `CDN_UNAVAILABLE` (the storage service is briefly
  unreachable and nothing was stored: retry after `retryAfterS`) next to `UPLOAD_BUSY`.
- README and wiki: the 0.4 content rating is named « SFW 13+ » (safe for teens and up), like on the site; the
  presets are described (`max`, `ultra` and `ultimate` finish with a model upscale); downloads document their
  retries and the two busy 503s.

## 3.8.2 (2026-12-19)

Documentation only; no change to the API, types or behaviour.

- The 2DAI Studio now names its Folder box « Collection » and its Save box « Save to collection » (same box ids,
  `folderId` unchanged). The doc comments of `StudioBox`, `StudioIssue`, `StudioInputs` and `FolderGoneError` use
  the new names.

## 3.8.1 (2026-12-19)

Release process only, no code change.

- Published by **npm trusted publishing**: GitHub Actions authenticates to npm with its OIDC identity, and no npm
  token is stored anywhere. Each version carries its npm provenance (the commit and workflow that built it).

## 3.8.0 (2026-12-15)

Additions only, no breaking change.

- **The ultrawide format.** `aspectRatio: '21:9'` (the site's « Ultrawide ») on `generate.image`,
  `generate.artisticStyle` and the reference tools: 1568 × 672, like the other ~1 MP buckets. Before 3.8.0 this value
  was not in the type and sent no size, so the server made the default square.
- **`me().styles`** (server 2.16.1+): the style ids `generate.image` (`styles.image`) and `generate.video`
  (`styles.video`) accept, each `{ id, name, description }` (`StyleInfo`).

## 3.7.2 (2026-12-15)

Documentation only, no code change.

- The engines are **Gen8.2** (video and images): the README and the type docs (`modelLabels`, `channels`, `aiModel`)
  name it, and older creations keep the version that rendered them (`gen8.1`, `gen8.0`).
- `style: 'auto'` lets the server pick the style from the prompt (the quality is picked by your tier).
- The content-rating table states its audience: under 0.6 safe for everyone, children included; 0.6 an adult audience
  but safe for work; 0.8 and above not safe for work.
- The TIXI chat routes also refuse `thinking` (Extra Thinking) with `UNSUPPORTED_FIELD`, like mode, NSFW, auto-launch
  and pinned.

## 3.7.1 (2026-12-07)

- **A waiting call follows a duplicate only with your own `clientToken`.** In 3.7.0 a waiting call (`wait: true`)
  without a `clientToken` followed any 409 `IDEMPOTENT_RETRY` that named a job. Before server 2.15.9 the server's own
  5 s match ignored some fields (wallpaper `dimension`, `negativePrompt`, `enhanced`, video `aspectRatio`,
  `audioUse`, the prompt past 500 characters), so two different requests sent together could resolve with the same
  creation, reported as a success. Now, without your own token, the duplicate throws as in 3.6.0: a
  `ValidationError` with code `IDEMPOTENT_RETRY` and the first job in `err.queueId`. With your own token, nothing
  changes. To run several identical generations at once, give each call its own `clientToken`.

## 3.7.0 (2026-12-06)

A paid generation is never lost while waiting, fewer requests per generation, folder-group colours, simpler
internals. Additive: every exported name, method, option, field, error class and code of 3.6.0 is unchanged. The
features marked « server 2.15.7+ » need that API; on an older server they are simply absent.

- **`generate.similar` takes `clientToken`** (new exported `SimilarOptions`), like the other `generate.*` methods: a
  retry with the same token is not charged again (server 2.15.7+; the server used to drop it on this route).
- **A duplicate submit follows the first job.** 409 `IDEMPOTENT_RETRY` now carries the first job's `queueId` (only
  your own; server 2.15.7+). A waiting call (`wait: true`) follows that job and resolves with it — charged once, its
  `costUsd` and `quality` — instead of throwing; with `wait: false` the `ValidationError` carries it (`err.queueId`).
- **`queue.getMany(queueIds)`** — up to 50 jobs in one `GET /v1/queue?ids=…` (server 2.15.7+): `{ items, missing }`
  (new exported `QueueBatch`), `items` in the order asked, `missing` the ids unknown or not yours. 400
  `QUEUE_IDS_REQUIRED`, `TOO_MANY_QUEUE_IDS` (`max`, `got`), `INVALID_QUEUE_ID` (`queueId`).
- **`QueueState.creation`** — a completed job carries its creation (exactly `creations.get`) while it is yours (server
  2.15.7+). A waited generation uses it and skips `GET /v1/creations/:id`; without it the SDK still fetches.
- **Folder groups**: `FolderGroup.color`; `folders.groups.create({ title, color })` (a bare title still works),
  new `folders.groups.update(groupId, { title?, color? })`, `folders.groups.list({ sort })` (a bare `AbortSignal`
  still works); palette violet, indigo, blue, sky, teal, green, amber, orange, pink, red (else 400 `INVALID_COLOR`).
  New exported `FolderGroupInput`, `FolderGroupPatch`, `FolderGroupListOptions`, `FolderGroupListArg`. `FolderSort`
  documents an unknown value as `index`.
- **`QualityPreset` is exported** (the presets of `me().qualities` / `me().channels`).
- Server contracts now documented: a policy key on a `finance` route gets `KeyPolicyForbiddenError` (was
  `ScopeError`); every `MISSING_SCOPE` carries `requiredScopes`; 409 `CLONE_NOT_PUBLISHABLE` on `creations.publish`
  (a `ValidationError`, like the other publish refusals); `NOT_IN_TRASH` is 409 everywhere (a Studio purge race used
  to answer 404). Default messages added for the new codes.
- **Fix — a failed status read no longer drops a paid job.** `generate.*({ wait: true })`, `queue.waitFor` and
  `studio.runs.waitFor` used to throw at the first status read that failed past the transport's own retries — a 429
  (the IP throttle answers an empty 429 with no `Retry-After`), a 5xx, a network drop, an API restart — and the error
  of a waited generation carried no `queueId`, so a generation that was accepted and charged could not be found again
  (a caller re-submitting it paid twice). The wait now reads again at the next tick until its deadline, then throws
  `TimeoutError` with the `queueId` / `runId`. Errors that are not transient (a key without `read`, a revoked key,
  404, a caller abort mid-read) still throw at once, now with the job's id in `details`.
- **`ApiError.queueId`** (new getter, on every error class): the generation an error is about. Set on every error a
  waiting call throws once the submit was accepted, and on `IDEMPOTENT_RETRY`; `GenerationFailedError.queueId` is
  unchanged.
- **Retries**: every GET is retried on 429 / 5xx / network errors (as before), now including
  `artisticStyles.list`, which was the only read sent once. Writes are still sent once; the Studio quote (a POST that
  writes nothing) is still retried.
- **Uploads**: the 3-minute upload timeout is now a floor: a client `timeoutMs` above it applies to uploads too (it
  was cut at 180 s). An MP3 sent as bytes without a `filename` is named `upload.mp3` (was `upload.mpeg`; the server
  reads the MIME type, the name only labels the file).
- **Types, matching the server**: `CreationActivity` gains `'tg'` (made through the official Telegram bot),
  `'communityuploads'` and `'communitycreations'` (your community bot's members), which `/v1/creations` already
  accepted; `creations.move` returns `previousFolderId` (the server already sent it, to undo a move);
  `ArtisticStyle.thumbnailCreationId`.
- `normalizeQueue` no longer throws a `TypeError` on an empty status answer.
- Default error messages for `AUTH_UNAVAILABLE`, `IDEMPOTENT_RETRY`, `NOT_PENDING` and `KEY_POLICY_TOOL` when the
  server sends none.
- Internals: one wait loop for generations and Studio runs (`wait.ts`), one request path for JSON and bytes, the
  retry rule derived from the method (GET = retried) instead of a flag on each call, shared query helpers; no
  behaviour change beyond the points above (a retry-policy test pins every method).
- JSDoc: the scope and the main refusals of each method; README « Generating » shows how to collect a job from
  `err.queueId`; wiki pages aligned with the server.

## 3.6.0 (2026-12-02)

TIXI chats and AI Pro Studio by API key, and the default API address moves to `https://api.2dai.io`. Additive: every
existing method and field is unchanged. The chats and Studio namespaces need a server with the `/v1/chats` and
`/v1/studio` routes.

- **Two new opt-in scopes**, `chats` and `studio` (`Scope` gains `'chats' | 'studio'`), never in a key's defaults and
  each used with a verb. Scopes are fixed at mint: a key needs to be minted with them.
- **`client.chats`** (`chats` + `read` / `manage`): `list` (search in titles and summaries, folder, favourite, mode,
  trash, `excludeNsfw`), `get` (a page of messages with `before` / `from`, `maxChars`, references, draft; results'
  `downloadUrl` made absolute), `update` (title, favourite), `move`, `trash`, `restore`, `delete` (from the trash
  only), `restoreMany`, `purge`, `emptyTrash`, and `chats.folders`. Nothing writes a message, creates or branches a
  chat, or changes its mode / NSFW setting; a read writes nothing.
- **`client.studio`** (`studio` + `read` / `manage` / `generate`): `workflows` (list, get = a readable summary, never
  the raw graph; update title / favourite / lock, move, trash, restore, delete, batch, emptyTrash), `runs` (free
  `quote`, `run` with `inputs`, `force`, `revision`, `maxCostUsd`; `get`, `list`, `waitFor`, `cancel`, `resume`),
  `tasks` (list, get, create — on by default —, update, delete) and `studio.folders`. Every paid step of a run is
  charged through the key that started it (a resume by key charges the rest to that key); `maxCostUsd` refuses a run
  quoted above it and also stops a run mid-way, resumable. Nothing creates, duplicates or edits a workflow graph.
- `me().studio` (key with the `studio` scope and no policy): Studio open or not, workflows, tasks, live runs, limits.
- **Typed errors**: `KeyPolicyForbiddenError` (403 `KEY_POLICY_FORBIDDEN`: bot, community and partner keys on chats,
  Studio and the `finance` routes), `RunInProgressError` (`runId`), `CostAboveMaxError`, `FolderGoneError`,
  `TurnInProgressError`, `StudioPausedError`, `GraphEditNotAllowedError`, `UnsupportedFieldError`;
  `SpendLimitError.headroomUsd`, `ScopeError.requiredScopes`, `TimeoutError.runId` (from `studio.runs.waitFor`).
- README sections « TIXI chats » and « Studio », REST table rows; wiki pages « TIXI chats » and « Studio », Keys &
  Scopes, Errors, API Reference.

- `baseUrl` defaults to `https://api.2dai.io` (it was `https://dapp.2dai.io:444`). The old address keeps working,
  and `baseUrl` can still be set to any origin, the old one included. Relative `downloadUrl`s and `cdn.url()` follow
  `baseUrl`, so they now point at `https://api.2dai.io` too. README, Getting Started, API Reference, REST API and
  Downloading use the new address.
- API change now documented: `generate.wallpaper` with an unknown `dimension` is refused before any charge, 400
  `INVALID_DIMENSION` (a `ValidationError`) with `message` and `allowed`. Accepted ids: `standard`, `photo`,
  `widescreen`, `ultrawide` (landscape, each with its own price) and `square`, `portraitphoto`, `portraitstandard`,
  `portraitwidescreen`, `phonefullscreen` (at the `standard` price). JSDoc of `WallpaperParams.dimension` and
  `generate.wallpaper` updated.
- `StatsOverview.storage.conversationBytes` (optional, type only): the size of your TIXI conversations, counted in
  `usedBytes`. The server already sent it.
- Server side: the SDK is called from your backend. Browser calls work only from 2DAI's own origins; in your own web
  app use your backend or a same-origin proxy that forwards `Authorization`, and never ship the key to the browser.
  README, Home, Getting Started, Troubleshooting, Uploads and Downloading say so.
- Idempotency: the SDK sends no token. The server de-duplicates an identical submit within ~5 s by itself (409
  `IDEMPOTENT_RETRY`); pass your own hex `clientToken` to set the window (Getting Started was wrong).
- `viewUrl` is MCP only: the README and Generating now say to show the creation (`creations.get(id)`, or the 2DAI
  cloud drive) instead.
- REST reference: `GET /v1/artistic-styles` and `POST /v1/generate/artistic-style` documented; `aspectRatio` on
  `POST /v1/generate/image`; the `bot` source and the `2dai-telegram-bot` User-Agent token (`api` rows show in the
  SDK collection too); `ACCOUNT_UNAVAILABLE` spelled out; `503 AUTH_UNAVAILABLE` and the empty-body 429 (IP throttle)
  on any endpoint; upload tiers and size caps (Explorer 10 MB · Holder 25 MB · Believer / Supporter 50 MB · Founder
  100 MB, MP4 / M4V from Holder); `conversationBytes`; `?watermark=1`; style-transfer and Artist Painter from Explorer.
  The README REST table adds `generate/similar`, `creations/:id/clone`, the artistic-style routes and the NSFW /
  score routes.
- `CdnTransform.watermark` documented (API Reference, Downloading).
- `inProgress` is not a server status: dropped from the docs' status lists, kept in `QueueStatus` for compatibility.
- Errors: `TIER_DOWNGRADED` text matches the server; `ENGINE_RETIRED`, `ARTISTIC_STYLE_*`,
  `WALLPAPER_PRIMARY_MISSING`, `NO_IMAGE_OUTPUT` / `NO_VIDEO_OUTPUT`, `VISION_UNAVAILABLE`, `ADMIN_CANCELLED` listed;
  missing imports added to the snippets. Troubleshooting lists `NO_INPUT`, `INVALID_TRANSFORM`,
  `RANDOM_NOT_SUPPORTED`.
- Smaller fixes: the Recipes create their output folders (`mkdir … { recursive: true }`); a relative `downloadUrl` is
  fetched from `https://api.2dai.io` + `downloadUrl` (not under `/v1`); `'face ref'` wording gone; `integration`
  lists `'telegram'`; `artisticStyles.list` under the `read` scope; a key's secret and scopes are fixed at creation
  (only its label and spend cap change); `source` lists `bot` (and the import-only `legacy` / `gen6`).

## 3.5.0 (2026-11-17)

Links and refusal fields. Additive: nothing removed, every existing field unchanged.

- `Account.links` (optional): the public 2DAI links `GET /v1/me` now sends, every URL absolute (https): `website`
  (`https://www.2dai.io`), `terms` (the Terms of Use, `https://www.2dai.io/terms`), `privacy` (the privacy policy) and
  `socials`, every community network the site lists, in its order: Telegram, X, Instagram, YouTube, Reddit, TikTok
  (`{ id, name, description, url }`). New exported types `PlatformLinks` and `SocialLink`.
- Moderation refusals (`NSFW_REJECTED` on a prompt or an upload, `NSFW_REFS_BLOCKED` on a reference image) answer
  `{ error, message, category?, termsUrl }`: `message` is the reason (one sentence per category, never the prompt,
  ending with « See the Terms of Use. »), `category` names the prohibited category when the server knows it, and
  `termsUrl` is the Terms of Use link, absolute on `/v1`.
- `ApiError` gains `category` and `termsUrl`, so every error class reads them; `termsUrl` is always absolute (a relative
  `/terms` from an older server is resolved on www.2dai.io) and `undefined` on errors that are not refusals.
- `NsfwRejectedError` gains `blockedCreationIds` (on `NSFW_REFS_BLOCKED`). `ApiError.from` also maps any other answer
  that carries `termsUrl` to `NsfwRejectedError`, so a future refusal code still lands on the refusal class.
- README: a « Links » section (Terms of Use, privacy, website, every network) and the refusal fields under Error
  handling.

## 3.4.0 (2026-11-12)

Engine profiles (server 2.9.0): every rule of a channel now comes from the profile of the engine behind it, and the
server says so per channel. No wire change on the SDK side, nothing removed.

- `Account.channels` (optional, additive): per model channel, the engine behind it with what it takes and this
  account's access resolved, `null` when the channel is closed. `AccountVideoChannel`: `engine`, `family`, `label`,
  `allowed`, `qualities`, `durations`, `defaultDuration`, `refs` (`max` counts the first frame when `firstFrame` is
  true: Gen8 video = 7, so up to 6 `refCreationIds`), `audio` (`output`, `reference`, `uses`), `aspectRatios`,
  `outputFps`, `negativePrompt`, `traits`. `AccountImageChannel`: the same minus the video fields (Gen8 images:
  `refs.max` 6). New exported types `AccountChannelBase`, `AccountVideoChannel`, `AccountImageChannel`,
  `VideoDurationOption`.
- The flat keys of `me()` (`modelChannels`, `modelLabels`, `qualities.*`, `videoDurations`, `videoDurationsNext`,
  `canUseVideo`, `canUseImageNext`, …) stay and keep their values: `channels.video.default.qualities` equals
  `qualities.video`, `channels.video.default.durations` equals `videoDurations`, and so on. Read `channels` for the
  reference cap, sound, aspect ratio and frame rate instead of assuming them.
- `TierError` gains `family` (`'video'` / `'image'`), `channel` (`'default'` / `'next'`) and `engine` (`'gen8'`, …).
  On a 403 `TOOL_NOT_ALLOWED_FOR_TIER` for a generation channel, `tool` is now the family, `'video'` or `'image'`
  (servers before 2.9.0 sent `'video-next'` / `'image-next'`); `channel` and `engine` say which channel was refused.
  Other tools keep their own id (`style-transfer`, …).
- `DurationError` gains `channel` and `engine`; `allowed` is the ladder of the engine behind the channel.
- JSDoc: `refCreationIds` and `audioCreationId` point at `me().channels` for the caps of the engine behind the channel.

## 3.3.1 (2026-11-11)

The next channel closed on 2026-11-11 (server switch): `videoModel: 'next'` / `imageModel: 'next'` answer 400
`VIDEO_MODEL_UNAVAILABLE` / `IMAGE_MODEL_UNAVAILABLE`, uncharged, with the server's `message`, until a new engine opens
them (`me().modelChannels`). The default channels keep the Gen8.1 engines. No type is removed.

- `generate.video` no longer sends `frameInterpolation`. The field stays in `VideoParams`, `@deprecated`, so existing
  calls compile; the Gen8 video engine renders at its native 24 fps and ignored it already.
- JSDoc: the Gen7 clauses of `negativePrompt`, `refCreationIds` and `aspectRatio` are gone (no channel serves Gen7).
  Older Gen7 creations keep their `aiModel` / `videoEngine` / `imageEngine` values.
- README: `next` is described as closed since 2026-11-11.

## 3.3.0 (2026-11-08)

New aspect ratio `'9:19.5'`, phone full screen: a picture that fills a modern phone screen edge to edge in portrait
(iPhone since the X, Galaxy S, e.g. 1320×2868 and 1440×3120 panels). `'9:16'` stays the Reels / Stories / TikTok
shape; on these phones a 9:16 wallpaper loses about 18 % of its width.

- `AspectRatio` gains `'9:19.5'` (additive). `generate.image` sends it as 672×1456 like the other ~1 MP buckets; the
  quality still decides the resolution, so the price does not change.
- `generate.video` accepts `aspectRatio: '9:19.5'` on a Gen8 channel.
- `aspectRatio: 'auto'` may now resolve to `'9:19.5'` (phone wallpapers, lock screens).

## 3.2.0 (2026-11-03)

The default channels move to the Gen8 engines (server switch of 2026-11-03). The SDK no longer encodes engine rules on the
value `'next'`: every rule of a channel follows the engine behind it, and `me()` reports it.

Behaviour:

- `generate.video` sends `refCreationIds` (as `inputCreationIds`) and `aspectRatio` on every channel. The server keeps
  what the engine behind the channel takes: the Gen8 engine reads the first frame plus up to 6 references and the
  ratio, a Gen7 engine animates the first frame only. Up to 3.1.3 the SDK dropped both unless `videoModel: 'next'`, so
  a Gen8 default channel lost them without a word.
- Every video job waits up to **20 min** by default (`generate.video`, `generate.similar` of a clip, `queue.waitFor`
  of a clip) instead of 5 min. An explicit `timeoutMs` still wins. A `TimeoutError` never cancels the job: it keeps
  rendering and stays charged, so collect it with `queue.waitFor(queueId)` instead of submitting again.
- New error classes: `DurationError` (400 `INVALID_DURATION`, a `ValidationError`; `allowed` lists the lengths of the
  channel in exact seconds) and `GenerationPausedError` (503 `GENERATION_PAUSED`: submits are frozen for a short
  maintenance, nothing is charged or queued, retry later; the SDK never retries a submit by itself). The fallback
  messages of `VIDEO_MODEL_UNAVAILABLE` / `IMAGE_MODEL_UNAVAILABLE` say the channel is closed; the server's own
  `message`, which says what to send instead, still takes priority.
- New error classes for the key policy caps, both direct `ApiError` subclasses as before: `KeyPolicyQualityError`
  (403 `KEY_POLICY_QUALITY`, with `maxQuality` and `kind`, `'image'` or `'video'`) and `KeyPolicyDurationError`
  (403 `KEY_POLICY_DURATION`, with `maxVideoDurationSec`). Nothing is charged on either.
- `generate.video` without a first frame (`inputCreationId` empty or missing) still answers 400
  `INPUT_CREATION_REQUIRED`: a reference never becomes the first frame.

Types (additive, nothing removed):

- `Account.modelLabels`: per channel, the engine behind it (`ModelLabel`: `engine`, `family`, `label`), `null` when
  the channel is closed. Name the engines from here.
- `Creation.videoEngine` / `imageEngine` and `QueueState.videoEngine` / `imageEngine` (optional, read-only): the
  engine that rendered the row. Classify history by engine (or `aiModel`), not by `videoModel === 'next'`: new Gen8
  rows carry `videoModel: 'default'`.
- `KeyContext.maxQuality` / `maxVideoQuality` / `maxVideoDurationSec` (optional): the ceilings of a key with a
  policy, as `/v1/me.key` reports them (`maxVideoQuality` is `high` at most for a bot key in community mode and for
  the Telegram bots; another policy key keeps its own cap, a key without a policy has none).
- `QueueTicket.duration` (optional): the effective length of a video submit or similar, in seconds; a server-derived
  similar may be shorter than the source when the tier or key no longer allows it.
- `VideoParams.frameInterpolation` is `@deprecated`: the Gen8 engines ignore it (native 24 fps, no double price).
- JSDoc rewritten per channel: lengths, presets, reference caps and sound come from `me()` (`videoDurations`,
  `qualities`, `modelChannels`, `modelLabels`); no engine is assumed behind `'default'` or `'next'`.

README: rewritten for the Gen8 default channels (sound, 6 references, exact lengths, the tier ladders, the `next`
closing date); lengths, presets and engines point to `me()`.

What the server switch changes, with or without this release:

- Default video: clips with sound, at the length asked, at 24 fps. `duration` is one of `me().videoDurations`, exact
  seconds (Gen8 ladder 1, 5, 8, 10, 12, 15, 17, 20, opened by tier); the creation's `duration` is measured on the file
  (up to about 0.25 s longer; a 1 s clip runs about 1.6 s). The retired 6 / 7 s lengths, and 6.5 / 7.5, answer 400
  `INVALID_DURATION`, uncharged.
- Presets and their tier gates follow the Gen8 ladders (`me().qualities`). An explicit preset that is now locked
  answers 403 `QUALITY_NOT_ALLOWED_FOR_TIER`, uncharged; `'auto'` keeps working. Video, and the MP3 upload of
  `uploads.audio`, open at Explorer (Holder before). Prices follow the Gen8 engines
  (`costUsd` on the ticket stays the truth), so key spend caps may be reached sooner.
- Default image: up to 6 references (`TOO_MANY_REFS` reports `max: 6`) and `negativePrompt` applied. Audio
  references work on the default video channel.
- `'next'` stays in the types, kept for the next engine. Until 2026-11-17, `videoModel: 'next'` / `imageModel: 'next'`
  serve the same engine as the default channel; after that they answer 400 `VIDEO_MODEL_UNAVAILABLE` /
  `IMAGE_MODEL_UNAVAILABLE`, uncharged, with a `message`, until a new engine opens them (`me().modelChannels`).
- `generate.wallpaper` is unchanged.

Migration:

- Drop `videoModel: 'next'` / `imageModel: 'next'` before 2026-11-17: the default channel renders the same engine.
- Pick `duration` from `me().videoDurations` and `quality` from `me().qualities` (`allowed`, `recommended`) instead of
  hard-coding 5 / 6 / 7 s or `'ultra'`.
- Classify creations with `videoEngine` / `imageEngine`, `aiModel` and `hasAudio`.
- Staying on 3.1.3 or older: references and ratio are dropped on the default channel, and a long clip ends in
  `TimeoutError` after 5 min while it still renders. Pass `timeoutMs: 1_200_000` or `wait: false` meanwhile.

## 3.1.3 (2026-10-31)

Documentation only, no code change:

- **Naming:** the Gen8 engines are now labelled **Gen8.1**, following the Gen7 naming: **Gen8.1 video** and
  **Gen8.1 images**. "Preview" is dropped. The API is unchanged (`videoModel: 'next'`, `imageModel: 'next'`,
  `modelChannels` still answers `'gen8'`).
- New creations rendered on a `next` channel carry `aiModel: 'gen8.1'`. Rows rendered before the Gen8.1 release keep `'gen8.0'`.
- API notes (no SDK change needed): `/v1/me` also returns `modelLabels` (per channel: engine, family and versioned label); on the
  REST routes `folderId` now accepts `root` (as the SDK already sends it) and answers `400 INVALID_FOLDER_ID` for any other value
  that is not a folder id, and `POST /v1/creations/:id/move` replies with `previousFolderId`.

## 3.1.2 (2026-10-29)

Documentation only, no code change:

- **Gen8 Preview image price:** about 1.1 to 1.9 times the same Gen 7.2 preset (was 1.2 to 2.6). The server now renders
  Ultra and Ultimate as one sampling pass plus a model upscale, and prices them on that shorter render time.
  `costUsd` on the ticket stays the truth.

## 3.1.1 (2026-10-29)

Documentation only, no code change:

- **Gen8 Preview video ladder:** `fast` from Holder, `normal` from Believer, `high` from Supporter, every preset at
  Founder (server change of 2026-10-29). `me().qualities.videoNext` already reports it per account.
- **Gen8 Preview image price:** about 1.2 to 2.6 times the same Gen 7.2 preset, after the 2026-10-29 price review.
  `costUsd` on the ticket stays the truth.

## 3.1.0 (2026-10-21)

- `creations.list` / `creations.random` take the studio's new cloud filters:
  - `likeFilter: 'liked' | 'unliked'`: the creations you (the key owner) liked, or the others. Works on every lens,
    shared folders included.
  - `mediaKind: 'image' | 'video' | 'audio'`: GIFs count as images, `'audio'` keeps the MP3 uploads. `random()` draws
    images and videos only, so `mediaKind: 'audio'` there rejects with 400 `RANDOM_NOT_SUPPORTED`.
  - `blockNsfw: true`: hide NSFW creations on this call even when the account shows them.
- An unknown `likeFilter` / `mediaKind` value rejects with 400 `INVALID_LIKE_FILTER` / `INVALID_MEDIA_KIND`.
- `LikeFilter` type exported. `ApiError` messages for `MEMORY_BUSY` (the file store is busy: 503 with `Retry-After: 30`;
  idempotent calls such as downloads are retried automatically, each wait following Retry-After capped at 15 s; the
  file store's own busy reply on `cdn.*` downloads is reported with this code too),
  `INVALID_LIKE_FILTER` and `INVALID_MEDIA_KIND`.
- `quality: 'auto'` on `imageModel: 'next'` now follows the same tier rule as the default model (Holder and above: a
  weighted draw over max / ultra / ultimate); Ultra and Ultimate are no longer excluded. Server change, no API change.

## 3.0.0 (2026-10-14)

- **BREAKING — `RefTool` drops `'face-ref'`.** Face Reference was merged into Character Consistency: send
  `tool: 'character-ref'` with the same references. `character-ref` keeps the exact same face when the references
  are face photos (features, proportions, skin tone) while the prompt drives outfit, body, pose and scene; full-body
  shots and character sheets work as before. A submit with `'face-ref'` is refused 400 `INVALID_TOOL`; older
  `face-ref` creations read back as `toolKind: 'character-ref'` (with `legacyToolKind: 'face-ref'` on the row).
  `creations.scoreFaceRef` stays: it scores a reference as a face shot, `scoreCharacterRef` as a character shot.
- **Gen8 image engine** behind `character-ref`, `style-transfer`, `smart-edit` and `generate.artisticStyle`: every
  reference is read natively (no more side-by-side bundling past three refs) and long literal prompts are honoured.
  Same preset ids and tier gates as before; `imageModel` is not involved and nothing changes for `generate.image`.
- Reference caps (strict, `TOO_MANY_REFS` before any charge): `character-ref` 6 (unchanged), `style-transfer` 6
  (was 3), `smart-edit` 6 — the image to edit plus up to 5 support refs (was 4), `generate.artisticStyle` 6
  subject images (was 3).
- Prices: these tools are now priced on the Gen8 image ladder plus a surcharge per reference; `style-transfer` and
  `generate.artisticStyle` keep their two-step multiplier on top. `costUsd` on the ticket stays the truth.

## 2.8.3 (2026-10-13)

- `uploads.image` accepts an `.m4v` by `path`/`filename` (its MIME resolves to `video/mp4`): the same ISO BMFF container as
  mp4, stored and served as `.mp4` by the platform. A DRM-protected file (iTunes / FairPlay, CENC) is refused with
  400 `PROTECTED_MEDIA`; an unreadable one stays 400 `INVALID_MEDIA`. No API change otherwise.

## 2.8.2 (2026-10-12)

- Prices: since 2026-10-12 a `next` image is priced on its render time measured on the standard workers — roughly
  four to seven times the same preset on the default model (Ultra and Ultimate now finish with a model upscale);
  the 2.8.1 "three times" wording is outdated. `costUsd` on the ticket stays the truth. No API change.

## 2.8.1 (2026-10-11)

- Prices: since 2026-10-11 a `next` image is priced on its render time — roughly three times the same preset on the
  default model (Ultimate more) — the 2.8.0 "a little more" wording is outdated; `costUsd` on the ticket stays the truth.
- Docs: `negativePrompt` is applied by **Gen8 Preview images** since 2026-10-11 (the engine now samples with
  guidance above 1); the 2.8.0 note saying the preview ignored it is outdated. The Gen7 image engine still renders
  without it. No API change — the field was always accepted on every image channel.

## 2.8.0 (2026-10-10)

- **Naming** — both Gen8 engines are now named **Gen8 Preview**: **Gen8 Preview video** (formerly "Gen8 Flash") and **Gen8 Preview images**; the API is unchanged (`videoModel: 'next'`, `imageModel: 'next'`).
- **Gen8 Preview images** — `generate.image({ imageModel: 'next' })` runs the preview of 2DAI's next image
  engine: up to **6** `refCreationIds` kept natively (3 on the default model), legible text in the picture, long
  literal prompts honoured, same quality ids (`fast` … `ultimate`, `auto` picks between `high` and `max`).
  The channel opens at Holder: `me().canUseImageNext` says whether the account may submit it and
  `me().qualities.imageNext` lists its presets with `allowed` resolved; a submit below the gate is a 403
  `TOOL_NOT_ALLOWED_FOR_TIER` (`tool: 'image-next'`), 400 `IMAGE_MODEL_UNAVAILABLE` when the engine is off,
  403 `KEY_POLICY_CHANNEL` when the key's policy stops at `default`. Prices: a `next` image costs a little more
  than the same preset on the default model, and every reference now adds a surcharge on both image models
  (`costUsd` on the ticket is the truth). Finished creations are stamped `aiModel: 'gen8.0'`. Additive.
- Queue states and creation rows carry `imageModel` and `videoModel` as typed fields (`videoModel` was declared on
  `QueueState` since 2.6.0 but never populated by `queue.get()` / `waitFor()` — fixed).
- `QueueState.startedAt` — when a worker picked the job up (server ≥ 2.5.0); absent while the job still waits.
- Docs: `negativePrompt` is optional and not every engine applies it — Gen8 Preview images currently ignore it (the field is still accepted).
  With `createdAt` it gives the elapsed render time of a long Gen8 clip.
- `TierError` gains `requiredTier`, `requiredTierName`, `tool` and `quality` getters over what the server already
  sent; `KEY_POLICY_CHANNEL`, `IMAGE_MODEL_UNAVAILABLE` and `VIDEO_MODEL_UNAVAILABLE` get a default message.
- The SDK no longer attaches its own `clientToken` to generation submits. The server only honours a hex token
  (`[0-9a-f]{1,64}`) and silently ignored the SDK's `sdk_…` value, deriving its own 5 s hash of the call
  instead — so nothing changes on the wire or in billing: an identical immediate retry is still de-duplicated
  server-side (`409 IDEMPOTENT_RETRY`), and a token you pass yourself still goes through and sets the window.
  Doc comments and wiki corrected accordingly.

## 2.7.0 (2026-10-07)

- **Audio reference for Gen8 Flash** — `uploads.audio({ path: './track.mp3' })` uploads an MP3 (5 min max,
  Holder tier and up) and `generate.video({ videoModel: 'next', audioCreationId, audioUse: 'music' | 'voice' })`
  renders the clip with it: `music` = soundtrack / sound design, `voice` = a voice sample the speaking character
  follows. The audio counts as one more reference for the price; 400 `AUDIO_REF_NEXT_ONLY` on the default model,
  `INVALID_AUDIO_REF` when the creation is not an audio file.
- Creation rows carry `mediaKind` (`image` | `video` | `audio`), `duration` (seconds) and `hasAudio`; `.mp3` is
  known to the upload MIME table and to `cdn.download`. Additive.

## 2.6.1 (2026-10-06)

- `generate.video` takes `enhanced` — with `style: 'raw'` TIXI writes the motion scenario (Video) or the
  full Gen8 Flash brief from your idea; a prompt starting with "tixi " adds a thinking pass (the word itself
  is dropped from what TIXI reads). Every other video style, and `auto`, already runs TIXI and cannot switch
  it off. No extra credit. Additive.

## 2.6.0 (2026-10-06)

- **Gen8 Flash (Preview)** — `generate.video({ videoModel: 'next' })` runs the preview of 2DAI's next video
  engine: clips with sound, from a first frame (`inputCreationId`) plus up to 6 `refCreationIds`, optional
  `aspectRatio`; the default wait for a `next` clip is 20 min. `me()` reports `canUseVideo`,
  `videoDurationsNext` (tier lock resolved), `qualities.videoNext` and `modelChannels`; queue states carry
  `videoModel` and the finished creation is stamped `aiModel: 'gen8.0'`. Lengths and presets follow the account: `fast` and 1, 5, 8 or 10 s at launch. Additive.
- Prompt caps follow the tier up to **20,000** characters (Founder); `me().promptMaxChars` stays the source of truth.

## 2.5.9 (2026-09-27)

- Prompt caps now follow the account's tier (1,500 characters as a Guest, up to 8,000 from
  Supporter). `Account.promptMaxChars` is the cap for the calling account and the new
  `Account.promptMaxCharsNext` names the first tier that raises it. A longer `prompt` is refused with
  `ValidationError` code `PROMPT_TOO_LONG` (details: `max`, `got`, `tier`, `next`) before any charge; a
  longer `negativePrompt` is truncated to the cap; an empty prompt stays `INVALID_PROMPT`. Additive, no
  breaking change.

## 2.5.8 (2026-09-26)

- `Account.promptMaxChars` — `client.me()` now reports the longest `prompt` / `negativePrompt`
  the generate calls accept, in characters. The cap is raised to **4,000** characters server
  side in the same wave; read it from `me()` instead of hard-coding it. Additive, no breaking
  change.

## 2.5.7 (2026-09-23)

- Docs only, no API change: a **content-rated** result is not an error. A creation with
  `nsfwFlagged: true` (`nsfwRate` 0.8 or 0.99) completed and was charged; it stays masked in
  the owner's drive, is left out of public feeds and cannot be published
  (`NSFW_NOT_PUBLISHABLE`). Point users to `viewUrl` to review it instead of retrying. Only
  `NSFW_MAX_EXCEEDED` discards the output. README + wiki (Generating → Content rating, Errors).
- Server side in the same wave: the classifier's caption-based "uncertainty floor" is gone —
  a 0 verdict is no longer raised to 0.8 because the caption contained words like "blank" or
  "indistinct" — and featureless nude figures (mannequins, dolls, statues) are rated 0.8.

## 2.5.6 (2026-09-18)

- `QueueState.errorCode` / `QueueState.errorMessage` — a failed, timed-out or expired
  job now carries a machine-readable code (`CAPACITY_FULL`, `EXPIRED`,
  `GENERATION_TIMEOUT`, `NSFW_MAX_EXCEEDED`, `QUALITY_UNAVAILABLE`, …) to branch on, and
  a human-readable message to show a person ("No capacity left right now. You weren't
  charged — try again soon."). `error` keeps the raw outcome string, unchanged.
- `GenerationFailedError` exposes the same `errorCode` / `errorMessage` getters; its
  `message` is unchanged.
- Server side in the same wave: a generation that finds no free render capacity waits
  in the 2DAI queue instead of failing (sent again up to twice, never past the queue
  deadline), and long renders get up to 90 minutes.

## 2.5.5 (2026-09-10)

- `QueueTicket.quality` / `QueueState.quality` — the preset the server resolved
  at submit (what `auto` chose and what `costUsd` was priced on); `GenerationResult`
  carries it too.
- Server side in the same wave: a submit whose `inputCreationId` / `refCreationIds`
  / extraction refs name a creation that does not exist is refused up front with
  `404 CREATION_NOT_FOUND { missingCreationIds }` — before any charge, instead of
  failing minutes later on the worker.

## 2.5.4 (2026-09-10)

- `Account` (`client.me()`) gains `qualities` — every preset per generation
  type with `allowed` (tier lock resolved for the account) and `recommended`
  (image: `max`; video: `ultra`), `videoDurations` with `locked` /
  `recommended`, `defaultVideoDuration` (now 5 s), and the `quality` flags
  (`ultraImage`, `ultraVideo`, `ultimateImage`, `ultimateVideo`).
- Server-side in the same wave: prompts and `negativePrompt` accept up to
  2,500 characters; a video request without `duration` renders 5 s.

## 2.5.3 (2026-09-02)

- `groupId` on `creations.list()` / `creations.random()` — one lens across
  every folder filed in a folder group (the studio's sidebar groups). A mode
  like `folderId` or `sharedFolderId`: exclusive with the other modes, composes
  with every cross-cutting filter. Your own groups only.

## 2.5.2 (2026-09-02)

- `ArtisticStyle.directive` removed — an internal curation setting that was
  never meant for the public surface. Nothing else changes.

## 2.5.1 (2026-09-02)

- `ArtisticStyle.blurb` — the short public description shown under each style
  in the studio's picker, now returned by `artisticStyles.list()`.

## 2.5.0 (2026-09-01)

- New **Artist Painter** tool: `generate.artisticStyle({ prompt, artisticStyleId?, refCreationIds? })`
  paints your subject as a new work in a curated artistic style.
  `artisticStyleId` comes from the new `artisticStyles.list()` (read scope), or stays
  `'auto'` to let the server pick the best-matching artistic style. Up to 3 optional
  subject refs. Billed like style-transfer. The finished creation carries
  `artisticStyleName`.

## 2.4.1 (2026-08-21)

- `telegramUser` author attribution extended to `generate.imageWithRefs` and
  `generate.wallpaper` (was image/video/similar/uploads only) — official 2DAI
  bot integrations only, same key-policy rules as 2.4.0.
- `RefParams.refCreationIds` is now optional for `character-ref` submits
  on community-enabled keys: the platform supplies the community character's
  reference images automatically and caller refs are ignored. All other
  tools still require refs (`REFS_REQUIRED` / 400).
- `UploadInput.sceneDescription` (opt-in): the upload's generated caption
  focuses on the scene, outfit and pose instead of describing the pictured
  subject. Omitted = unchanged default caption.

## 2.4.0 (2026-08-11)

- `aspectRatio: 'auto'` on `generate.image` / `generate.imageWithRefs`: the
  sentinel is passed through to the server, where the 2DAI prompt agent picks
  the best-fitting ratio from your prompt (portrait for standing characters,
  wide for landscapes, square when nothing clearly leans either way). Explicit
  `width`/`height` still win; concrete presets still resolve client-side.
- `integration: 'telegram'` + `telegramUser` author attribution on
  image/video/similar/uploads — official 2DAI bot integrations only (the key
  must carry a bot policy with `acceptExternalAuthor`).

## 2.3.2

Docs-only release: adds an "About the models" section — clarifies that
generation runs on 2DAI's own **Gen 7.1** stack on the 2DAI Private Cloud,
never re-sold third-party model access. Same content mirrored on the wiki
and in the client's top-of-file docstring. No code changes.

## 2.3.1

Docs-only release: the README shipped in the 2.3.0 tarball predated the 2.3.0
feature set — this republishes with the full 2.3.0 documentation (browsing,
organising, stats, read-only wallet data) plus the npm badge. No code changes.

## 2.3.0

Additive release — no breaking changes. Requires the server wave shipped with
the 2026-08-04 /v1 parity update (older servers 404 the new endpoints and
ignore the new listing params).

### Added
- **The full listing engine on `creations.list`** — the same lenses and
  filters the studio's cloud drive uses. Modes (mutually exclusive, 400
  `CONFLICTING_FILTERS` otherwise): the default flat listing (unchanged),
  `activity` (`all`/`history`/`uploaded`/`likes`/`public`/`trash`/`sdk`/
  `mcp`/`portfolio`), `smart` (`faces`, `videos`, `crop`, `alpha`,
  `favorites`), and `sharedFolderId` (folders shared WITH you). Cross-cutting:
  `search` (tags + descriptions, trailing-`*` prefix tokens), `sort`
  (`newest`/`oldest`/`updated`/`size-*`/`type-*`), `ratioFilter`
  (`square`/`landscape`/`portrait`), `from`/`to` date range, `hideFiled`,
  and 1-based `page` offset paging alongside the `beforeDate` cursor. The
  page now also echoes `page`/`limit`/`count`.
- **`creations.random(filters)`** — ONE uniformly-sampled creation from the
  filtered collection (or `null`). Same filters as `list`, no paging;
  `list({ random })` is rejected client-side so the two contracts stay clean.
- **`creations.feed({ limit?, page?, includeNsfw? })`** — the cross-user
  public feed, newest-published first. Non-owner rows hide prompts.
- **Row enrichment** — `Creation` gains `description`, `folderId`, `inTrash`,
  `isPublicShared`, `likes`, `isLiked`, `isOwner`, `nsfwFlagged`, `username`.
- **`creations.like(ref, liked)`** — IDEMPOTENT like set (never a toggle, so
  retries are safe) → `{ liked, likeCount, changed }`.
- **NSFW + ref tooling**: `creations.flagNsfw` (manual safe→NSFW escalation,
  owner-only), `creations.explainNsfw` (vision-LLM "why was this flagged",
  cached on the row), `creations.scoreFaceRef` / `scoreCharacterRef`
  (ref-quality scores, cached). The uncached calls burn an LLM pass and need
  the `generate` scope.
- **`creations.reorder(creationIds)`** — stamp drag-reorder order (≤1000).
- **`creations.batch(action, ids)`** — bulk trash / untrash / delete in one
  request (≤1000 ids) → `{ action, requested, processed, skipped }`.
- **`queue.cancel(queueId)`** — stop a PENDING generation; refund + slot
  release included. 409 `NOT_PENDING` once a worker picked it up.
- **`generate.wallpaper({ inputCreationId, dimension, … })`** — wallpaper-
  resize; `dimension` drives pricing (fail-closed), quality forced Ultra.
- **`'smart-edit'`** joins `generate.imageWithRefs` — refs[0] is the image to
  EDIT (≤4 refs), `prompt` is the edit instruction.
- **Upload lineage + targeting** — `uploads.image` accepts
  `croppedFromCreationId` / `erasedFromCreationId` (mutually exclusive) and
  `targetFolderId`; plus **`uploads.checkDuplicate(md5, folderId?)`** for an
  advisory pre-flight dedup probe.
- **Folder groups + richer folders** — `folders.groups.list/create/rename/
  remove` (sidebar groups; removing a group only detaches its folders);
  `Folder` gains `groupId` / `isFavorite`; `folders.create` takes `groupId`;
  `folders.update` takes `groupId: string | null`, `posterCreationId:
  string | null`, and `isFavorite`.
- **`stats` namespace** (scope `read`): `overview()` (storage / counters /
  streak / smart counts / per-tool recents), `generations({ days: 30 | 90 })`
  (volume + spend by day / tool / source), `top()` (most-used refs with
  suggested configs, styles, keywords). Cache-backed where noted.
- **`finance` namespace** — READ-ONLY money data, named 1:1 with the new
  opt-in `finance` key scope (money mutations stay dashboard-only):
  `wallet()`, `tier()`, `lock()`, `transactions({ limit?, page? })`,
  `balanceHistory({ limit? })`, `creditHistory({ limit? })`,
  `creditSources({ days? })`. `tokenPrice()` and `tiers()` only need `read`.
  `Scope` gains `'finance'`.

## 2.2.0

Additive release — no breaking changes. Requires the server wave shipped with
platform v20096 (older servers 404 the two new endpoints).

### Added
- **`generate.similar(ref, opts?)`** — re-run a stored creation ("Generate
  Similar"). The server re-derives the original tool's parameters (prompt,
  style, quality, dimensions, references) from the stored row and submits a
  fresh generation at the usual price, with the same `wait` / ticket contract
  as the other generate methods. Wallpaper-resize rows and raw uploads can't
  be re-derived and reject with a 400 `ValidationError`
  (`REGEN_UNSUPPORTED_TOOL`).
- **`creations.clone(ref)`** — byte-identical duplicate (images only). The
  copy gets its own CDN file, inherits the original's description, tags and
  moderation verdict, lands private in the same folder as the original
  (`move` it afterwards to relocate), and costs no credit. Clone chains are
  flattened server-side: cloning a clone points at the original. Requires
  the `manage` scope.
- **`creations.list({ usedRef })`** — filter to creations BUILT FROM a given
  creation: any reference slot (image refs, face/character refs, style
  sources) or lineage parent (retry, crop, erase, clone, edit) counts, with
  the same clone-family expansion as the studio's filter-by-reference lens.
- **`Creation.isCloned` / `Creation.clonedFromCreationId`** — typed on
  single-creation fetches (list rows stay curated and omit them).

### Fixed
- Old queue ids no longer go dark: the server now archives settled queue rows
  past the newest 200 per account, and `queue.get()` transparently resolves
  archived rows too, so a stored `queueId` keeps answering with its terminal
  status and `creationId` indefinitely. (Server-side change — no SDK code
  involved, documented here because 2.1.0 consumers could observe a 404
  `NotFoundError` on ids older than ~a day during the rollout window.)

## 2.1.0

> **Read the Breaking section even though this is a minor release.** Two
> published behaviours changed. A `^2.0.x` range resolves to this version
> automatically, so pin `2.0.2` if you need the old surface while you migrate.

### Breaking
- **`ClientOptions.userAgent` is removed.** It was a free-form string, but the
  server derives each creation's `source` from the User-Agent, and `source`
  drives the dashboard's SDK / MCP collections and the origin pills — an open
  string invited both typos and spoofing of a value the platform stores as data.
  Replaced by a closed set:

  ```ts
  new Client({ apiKey, integration: 'mcp', integrationVersion: '1.0.0' })
  ```

  `integration` is `'sdk'` (default) or `'mcp'`. `integrationVersion` must be a
  real `x.y.z`; a malformed value is replaced by `0.0.0` rather than omitted,
  because the token has to match `name/x.y.z` for the integration to be
  recognised at all. Normal consumers set neither and land as `sdk`, exactly as
  before. If you were passing `userAgent` to label your own traffic there is no
  replacement, by design: `source` records which official integration made the
  call, not who wrote the caller.

- **`folders.list` returns a page, not an array.** It was the one navigation
  surface with no bound at all — a drive with hundreds of collections returned
  every one of them in a single response.

  ```ts
  // before
  const folders = await client.folders.list();
  // after
  let page = await client.folders.list({ limit: 50 });
  while (page.nextBeforeDate) {
    page = await client.folders.list({ limit: 50, beforeDate: page.nextBeforeDate });
  }
  ```

  The cursor contract matches `creations.list`. The bare-`AbortSignal` call form
  (`folders.list(signal)`) still works; only the return type changed. Server-side,
  `GET /v1/folders` now defaults to 20 rows (max 100) where it used to return
  everything — a real change for a raw REST caller that sent no `limit`, **and
  for `2dai-cloud-sdk@2.0.x`**, whose `folders.list()` sends no params: against
  the updated API it returns the 20 newest folders (date order) instead of the
  full set. Upgrade to 2.1.0 for the cursor; the 2.0.x line is deprecated on npm.

### Added
- **CDN server-side resize** on `cdn.fetch`, `cdn.download`, `cdn.toBlob`,
  `cdn.toDataUrl` and `cdn.url`: `maxSide` (longest edge, aspect ratio
  preserved), plus `width` / `height` for a specific axis. The CDN does the work,
  so nothing is decoded client-side and a thumbnail costs a fraction of the
  transfer — measured against production, a 1164 kB asset returns at 132 kB with
  `maxSide: 512` and 47 kB at 256.

  ```ts
  const preview = await client.cdn.toDataUrl(gen, { maxSide: 512 });
  await client.cdn.download(gen, { maxSide: 256, savePath: './thumb' });
  ```

  `fetch` / `toBlob` / `toDataUrl` still accept a bare `AbortSignal` as their
  second argument, so existing calls are untouched. Non-finite or non-positive
  values now throw `ApiError('INVALID_TRANSFORM')` client-side rather than
  reaching the CDN as `?w=NaN`.

- `folders.list` accepts `sort` — `index`, `date-desc`, `date-asc`, `name-asc`,
  `name-desc`, `update-desc`, the same vocabulary the studio uses. Note the
  interaction with the cursor: `beforeDate` filters on the creation date, so it
  can only walk a date-descending sequence without skipping or repeating rows.
  Any other ordering is honoured but returns no `nextBeforeDate` — raise `limit`
  instead. Emitting a cursor that silently corrupts the sequence would be worse
  than withholding one.

### Fixed
- `expired` is now a terminal `QueueStatus`. The server marks stale pending jobs
  `expired`, but the SDK's terminal set omitted it, so `queue.waitFor` (and every
  `wait: true` generate call) kept polling a job the server had already settled,
  then threw `TimeoutError` instead of returning the state.
- The User-Agent reported `2dai-cloud-sdk/2.0.0` from every 2.0.x release — the
  version was hardcoded and had drifted from `package.json`. Corrected, and
  `npm run check:version` now fails the publish if the two ever diverge again.

### Documentation
- `enhanced` is documented properly: it routes your prompt through **TIXI**, the
  2DAI prompt agent, which expands a short brief into a full image-gen prompt
  (camera, lighting, composition, style anchoring) before the image model sees
  it. Costs ~2 s and no extra credit. Your text stays in `Creation.prompt`; TIXI's
  rewrite is in `raw.finalPrompt`. Also documented: face-ref, character-ref and
  wallpaper-resize always run TIXI regardless of the flag, and `generate.video`
  has no `enhanced` option at all.

## 2.0.2

### Documentation
- README now documents the **raw REST API** — base URL, bearer auth, the
  submit/poll flow with curl, and an endpoint table with required scopes —
  so non-JavaScript users have a first-class path. Full request/response
  shapes live in the new REST API wiki page.

## 2.0.1

### Added
- `Creation.source` — origin of a creation (`'web'` studio, `'sdk'`,
  `'mcp'`, `'api'` raw REST). Mirrors the dashboard's SDK / MCP cloud
  collections; stamped server-side from the request User-Agent.

## 2.0.0

Complete rewrite for the 2DAI v2 platform. **Breaking** — v2 is a new API and
a new client; v1.x code and `2dai_pk_…` keys do not carry over. Create a
`2dai_sk_…` key in your dashboard (**Integrations → API keys**) to get started.

### Added
- `Client` with typed namespaces: `generate` (image / image-with-refs / video,
  auto-polling by default), `creations` (list/get + move, trash, restore,
  delete, publish, unpublish), `folders` (list/create/update/delete),
  `uploads` (path / bytes / Blob / base64), `queue` (get / waitFor), and
  `cdn` (authenticated url / fetch / download / toBlob / toDataUrl).
- Typed error classes (`InsufficientCreditError`, `SpendLimitError`,
  `ScopeError`, `NsfwRejectedError`, `TierError`, `QueueLimitError`,
  `NotFoundError`, `RateLimitError`, `ValidationError`,
  `GenerationFailedError`, `TimeoutError` — all extending `ApiError`).
- Scoped API keys (`read` / `generate` / `manage` / `publish`) with optional
  per-key spend caps.
- Auto-minted idempotency tokens on generation submits; idempotent GETs retry
  on 429/5xx honouring `Retry-After`; submits never auto-retry.
- Request timeouts that also govern response-body reads; `AbortSignal`
  support end to end.
- Dual ESM + CJS build, TypeScript declarations, zero runtime dependencies,
  Node ≥ 18 and modern browsers.

### Removed
- The entire gen6-era 1.x surface.
