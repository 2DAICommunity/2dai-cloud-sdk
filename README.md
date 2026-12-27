# 2dai-cloud-sdk

[![npm](https://img.shields.io/npm/v/2dai-cloud-sdk)](https://www.npmjs.com/package/2dai-cloud-sdk)

Typed JavaScript/TypeScript client for the [2DAI](https://2dai.io) generation API.
Generate images and video, upload references, browse and organise your cloud
drive, and download results — all with an API key. Node 22+, server side (call it
from your backend, never from a browser). Zero runtime dependencies.

Not on JavaScript? The same platform is a plain REST API — jump to
[Use the REST API](#not-on-javascript-use-the-rest-api).

```bash
npm install 2dai-cloud-sdk
```

## Gen8 on the default channels

`generate.image` and `generate.video` run the Gen8 engines on their default channel; `me().modelLabels` names the
engine behind each channel (today **Gen8.3**), and every rule of a channel follows that engine:

- **Images**: up to **6** `refCreationIds` kept natively, legible text in the picture, long literal prompts honoured,
  `negativePrompt` applied at every preset.
- **Video**: clips **with sound** at 48 fps, from a first frame (`inputCreationId`) plus up to 6 `refCreationIds`
  (characters, props, places), an optional `aspectRatio` and an optional **audio reference** (`uploads.audio()` an
  MP3, then pass its id as `audioCreationId`, `audioUse: 'music'` for a soundtrack or `'voice'` for a voice sample).
  Lengths are exact seconds (1, 5, 8, 10, 12, 15, 17, 20, opened by tier); video opens at Explorer.
- Presets `fast`, `normal`, `high`, `max`, `ultra`, `ultimate`, the same ids for images and video; `max`, `ultra` and
  `ultimate` finish with a model upscale (a second pass). Presets and lengths depend on the tier: read
  `me().qualities` (with each preset's description) and `me().videoDurations` instead of guessing.
- What each channel's engine takes (reference cap, sound, aspect ratio, frame rate) is in `me().channels`
  (server 2.9.0+); `null` = the channel is closed.

`next` is kept for the next engine. The next channel closed on 2026-11-11: it answers 400 `VIDEO_MODEL_UNAVAILABLE` /
`IMAGE_MODEL_UNAVAILABLE`, uncharged, until an engine opens it (see `me().modelChannels`). Leave `videoModel` /
`imageModel` unset. Coming from 3.1.x: see the [CHANGELOG](./CHANGELOG.md).

## Get a key

Sign in at [2dai.io](https://2dai.io) (any active account works — no plan
required), then in the dashboard open **Integrations → API keys → + New key**.
Keys look like `2dai_sk_…`, carry scopes (`read`, `generate`, `manage`, `publish`, and the opt-in `finance`,
`chats`, `studio`), and can have an optional spend cap. The secret is shown once — store it somewhere safe. API
generations spend your account credit exactly like the studio. Full walkthrough:
[Getting Started](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/Getting-Started).

## Quickstart

```ts
import { Client } from '2dai-cloud-sdk';

const client = new Client({ apiKey: process.env.TWODAI_API_KEY! });

// Generates, waits for completion, and returns the finished creation.
const gen = await client.generate.image({ prompt: 'a red origami fox', aspectRatio: '1:1' });
console.log(gen.creationId, gen.downloadUrl);

// Save the actual bytes to disk (Node).
await client.download(gen, { savePath: './fox' }); // → ./fox.jpg
```

## Generating

`generate.*` submits to an async queue. By default it **polls to completion** and
returns the finished `GenerationResult`. Pass `{ wait: false }` to get the queue
ticket immediately and poll yourself. Submitting needs the `generate` scope; waiting reads the queue, so it needs
`read` too.

The charge happens when the server accepts the submit, so the SDK never loses a paid job: a status read that fails
for a moment (network, 429, 5xx) is simply read again until the deadline, and once the submit is accepted every error
— a `TimeoutError` at the deadline included — carries the job's `queueId`. Collect it, never submit again:

```ts
import { ApiError } from '2dai-cloud-sdk';

try {
  await client.generate.image({ prompt: 'a red origami fox' });
} catch (err) {
  if (err instanceof ApiError && err.queueId) {
    const state = await client.queue.waitFor(err.queueId);   // the paid job, still yours
  }
}
```

```ts
// One-shot (default): resolves when the image is ready.
const img = await client.generate.image({
  prompt: 'a neon city street, rain',
  aspectRatio: '16:9', // or 'auto' — the server picks the best ratio from the prompt
  // style + quality default to 'auto': the server picks the style from the prompt and the quality by your tier;
  // me().qualities lists the presets open to your tier and flags the recommended one
});

// `enhanced` rewrites your prompt with TIXI, the 2DAI prompt agent, before it
// reaches the image model — it fills in camera, lighting, composition and style
// from a short brief. ~2s extra, no extra credit. Your text stays in `.prompt`;
// TIXI's version is in `.raw.finalPrompt`.
const rich = await client.generate.image({ prompt: 'a warrior', enhanced: true });

// Up to 6 references kept natively, legible text, long literal prompts honoured.
const poster = await client.generate.image({
  prompt: 'a concert poster titled "NEON TIDE": the singer with the red braids on the neon-lit festival stage, bold white typography',
  refCreationIds: [singerId, venueId],      // optional, ≤6 (each adds a surcharge)
  quality: 'auto',                          // or an allowed id of me().qualities.image ('max' opens at Holder)
});

// Non-blocking: get a ticket now, poll later.
const { queueId } = await client.generate.image({ prompt: '…' }, { wait: false });
const state = await client.queue.waitFor(queueId, { timeoutMs: 300_000 });
state.creation;   // a completed job carries its creation (server 2.15.7+)

// Several jobs in one request (≤ 50): items in the order asked, missing = unknown or not yours.
const { items, missing } = await client.queue.getMany([queueId, otherQueueId]);

// Re-run a stored creation; a hex clientToken makes a retry safe (a repeat is not charged again).
const again = await client.generate.similar(gen, { clientToken: 'a1b2c3d4' });

// Reference tools (character-ref / style-transfer / smart-edit), on the Gen8 image engine:
const ref = await client.generate.imageWithRefs({
  tool: 'character-ref',         // 1–6 shots of one character; face photos lock the exact same face
  prompt: 'as an astronaut',
  refCreationIds: [gen.creationId],
});

// Smart edit: refs[0] is the image to EDIT, the prompt is the instruction.
const edited = await client.generate.imageWithRefs({
  tool: 'smart-edit',
  prompt: 'replace the background with a rainy neon street',
  refCreationIds: [gen.creationId],
});

// Artist Painter: paint your subject as a new work in a curated
// artistic style. `artisticStyles.list()` gives the ids; omit `artisticStyleId` for 'auto'.
const styles = await client.artisticStyles.list();
const painting = await client.generate.artisticStyle({
  prompt: 'a lighthouse on a stormy coast',
  artisticStyleId: styles[0]?.artisticStyleId,          // or 'auto'
  refCreationIds: [gen.creationId],        // optional subject images (≤6)
});

// Video from an existing still, with sound. `duration` is one of me().videoDurations
// (exact seconds, tier lock resolved). Every video style except 'raw' runs TIXI on your
// prompt (the style's guidance only exists through that rewrite); 'raw' sends it
// verbatim unless enhanced: true. An empty prompt on 'raw' or 'auto' runs the 'action'
// style, exactly as if you had picked it.
const vid = await client.generate.video({
  prompt: 'gentle camera push-in',
  inputCreationId: gen.creationId,
  duration: 5,
  style: 'raw',        // verbatim — add `enhanced: true` to let TIXI write the brief
});

// A first frame plus up to 6 references, a ratio and a longer clip. Clips render for
// minutes: the SDK waits up to 60 min for a video (set timeoutMs, or wait: false).
const scene = await client.generate.video({
  prompt: 'the kite surfer lands, waves at the camera, the crowd cheers',
  inputCreationId: gen.creationId,          // first frame
  refCreationIds: [characterId, placeId],   // optional, ≤6 (each adds a surcharge)
  duration: 8,                              // one of me().videoDurations (8 s opens at Holder)
  aspectRatio: '16:9',                      // 'auto' = the first frame's ratio
  style: 'raw', enhanced: true,             // your idea → TIXI writes the brief (shots, pictures, sound)
});

// With an audio reference: your MP3 as the soundtrack ('music') or as a voice
// sample the speaking character follows ('voice'). Counts as one more reference
// for the price.
const track = await client.uploads.audio({ path: './theme.mp3' });
const scored = await client.generate.video({
  prompt: 'the band walks on stage as the intro swells',
  inputCreationId: gen.creationId,
  audioCreationId: track.creationId,
  audioUse: 'music',
  duration: 5,
});

// Wallpaper-resize: expand a creation into a wallpaper dimension. It runs on its own
// engine: quality is always Ultra, the dimension drives the price, up to 3 extra references.
const wall = await client.generate.wallpaper({
  inputCreationId: gen.creationId,
  dimension: 'widescreen',   // 'standard' | 'photo' | 'widescreen' | 'ultrawide'
});
```

Each tool caps its references (6 image · 6 character-ref · 6 style-transfer · 6 smart-edit · 6 artistic-style ·
3 wallpaper · video: the first frame plus 6) — exceeding a cap rejects with `TOO_MANY_REFS`
before anything is charged. A ticket that is still **pending** can be stopped
with `client.queue.cancel(queueId)`; the charge is refunded. Details:
[Generating](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/Generating).

## Uploading your own media

Bring an image/gif/mp4 (an `.m4v` is accepted and stored as mp4) into your library so it can be used as a reference or
animated, or an MP3 that becomes the audio reference of a video clip. The
same moderation pass as the studio runs server-side.

```ts
const up = await client.uploads.image({ path: './portrait.jpg' });      // Node
const up2 = await client.uploads.image({ data: fileBlob });             // a Blob / bytes your backend holds
await client.generate.imageWithRefs({ tool: 'character-ref', prompt: 'in a suit', refCreationIds: [up.creationId] });

// An MP3 (5 min max, from Explorer, like video) as a clip's audio reference — see generate.video above.
const track = await client.uploads.audio({ path: './theme.mp3' });

// File it straight into a folder, and skip re-uploads with the md5 pre-flight:
const probe = await client.uploads.checkDuplicate(md5Hex, folder.folderId);
if (!probe.duplicate) {
  await client.uploads.image({ path: './portrait.jpg', targetFolderId: folder.folderId });
}
```

`targetFolderId` files the upload into a folder you can write to (403
`INVALID_FOLDER` otherwise). `croppedFromCreationId` / `erasedFromCreationId`
record the upload as a crop or erase edit of a creation you own. Details:
[Uploads](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/Uploads).

## Downloading

`client.cdn` authenticates with your key, so it works for private creations too.
Accepts a CDN id, a `Creation`, a `QueueState`, or a generation result.

```ts
await client.cdn.download(gen, { savePath: './out' });   // Node → './out.jpg' (ext inferred)
const asset = await client.cdn.fetch(gen);               // { bytes, contentType, ext }
const blob = await client.cdn.toBlob(gen);               // a Blob
const dataUrl = await client.cdn.toDataUrl(gen);         // a data: URL your backend can hand to its page

// The CDN can resize before it sends: `maxSide` scales the longest edge and
// keeps the aspect ratio, so one call covers portrait and landscape.
const preview = await client.cdn.toDataUrl(gen, { maxSide: 512 });   // 1164 kB → 132 kB
await client.cdn.download(gen, { maxSide: 256, savePath: './thumb' }); // composes with savePath
```

`maxSide` is what you want for previews and thumbnails; `width` / `height` target
one axis specifically and may crop.

**A link for someone who has no key** (server ≥ 2.18.6): `downloadLink` returns a URL that needs no header — a person
clicks it, or a tool that cannot send your key (an agent's web fetch) downloads it. One file, 3 downloads within 10
minutes, then 410; every download re-checks the key, the account and the file.

```ts
const link = await client.creations.downloadLink(gen.creationId);           // { url, expiresAt, maxDownloads: 3, … }
const clean = await client.creations.downloadLink(id, { watermark: false }); // Holder+ (else TierError)
const byCdn = await client.cdn.downloadLink(gen);                            // from a CDN id / result
```

A download is a read: the SDK retries it by itself on a 429 / 5xx (`maxRetries`, default 2), waiting the server's
`Retry-After` (capped at 15 s). That covers the CDN's two transient 503s: a busy file store (`MEMORY_BUSY`, about
30 s) and a watermark that could not be applied this time (`WATERMARK_BUSY` since 3.8.3: the body reads « Video
watermark failed, retry shortly » or « Image watermark failed, retry shortly », `Retry-After: 10`; the unwatermarked
file is never sent instead). If one survives the retries, the `ApiError` carries that code and `httpStatus` 503: the
creation is fine and nothing was charged, fetch again a little later. Details:
[Downloading](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/Downloading).

## Cloud drive

Organise your library from code — folders, moving, trash, publishing (scopes:
`manage` for organising, `publish` for the public feed).

```ts
const folder = await client.folders.create({ title: 'Brand assets' });
await client.creations.move(gen, folder.folderId);   // or move(gen, 'root')
await client.creations.publish(gen);                 // your generated work only (409 UPLOADED_ / NSFW_ / CLONE_NOT_PUBLISHABLE)
await client.creations.trash(gen);                   // reversible
await client.creations.restore(gen);
await client.creations.trash(gen); await client.creations.delete(gen); // permanent (trash first)
await client.folders.delete(folder.folderId, { trashContents: true });
```

## Browsing your library

`creations.list` speaks the same lenses and filters as the studio's cloud
drive — one *mode* per call (a folder, an activity view, a smart collection,
or a folder shared with you), plus filters that compose with any of them.

```ts
await client.creations.list({ folderId: folder.folderId });   // or 'root', or { trashed: true }
await client.creations.list({ activity: 'uploaded' });        // all|history|uploaded|likes|public|trash|sdk|mcp|tg|portfolio|communityuploads|communitycreations
await client.creations.list({ smart: 'faces' });              // faces|videos|crop|alpha|favorites

// Filters compose with any lens: whole-word search (trailing * = prefix),
// sort, aspect-ratio buckets, date range, the studio's Likes and Type filters…
await client.creations.list({ search: 'red fox*', sort: 'size-desc', ratioFilter: 'portrait' });
await client.creations.list({ folderId: folder.folderId, likeFilter: 'liked', mediaKind: 'video' });

// ONE uniformly-random creation from any lens (images and videos only), same filters:
const surprise = await client.creations.random({ smart: 'favorites', mediaKind: 'image', blockNsfw: true });

// The cross-user public feed:
const feed = await client.creations.feed({ limit: 48 });
```

Paginate with `nextBeforeDate` (limit 1..100) or 1-based `page`. Rows carry
`description`, `folderId`, `inTrash`, `isPublicShared`, `likes`, `isLiked`
and more. `tg` lists what you made through the official Telegram bot; `communityuploads` /
`communitycreations` what the members of your community bot uploaded / generated with your key. Details:
[Cloud Drive](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/Cloud-Drive).

## Organising

```ts
await client.creations.like(gen, true);              // idempotent SET, retry-safe
await client.creations.batch('trash', ids);          // bulk trash/untrash/delete, ≤1000 ids
await client.creations.reorder([id1, id2, id3]);     // stamp drag-reorder order

// Sidebar folder groups (with a colour) + folder metadata:
const group = await client.folders.groups.create({ title: 'Client work', color: 'teal' });   // or just a title
await client.folders.groups.update(group.groupId, { color: 'amber' });
const groups = await client.folders.groups.list({ sort: 'name-asc' });
await client.folders.update(folder.folderId, {
  groupId: group.groupId,            // null detaches
  posterCreationId: gen.creationId,  // null clears
  isFavorite: true,
});
```

Deleting a group only detaches its folders — nothing else is deleted. Colours: violet, indigo, blue, sky, teal, green,
amber, orange, pink, red. Sorts (`folders.list`, `folders.groups.list`): `index`, `date-desc`, `date-asc`,
`name-asc`, `name-desc`, `update-desc`.

## Account & history

```ts
const me = await client.me();
console.log(me.creditUsd, me.tier, me.key.scopes);
console.log(me.promptMaxChars, me.promptMaxCharsNext); // prompt cap for this tier (1,500 → 20,000), and the tier that raises it
console.log(me.modelLabels, me.videoDurations, me.qualities); // engine per channel, lengths and presets open to this tier
console.log(me.channels?.video.default?.refs.max, me.channels?.video.default?.audio); // what the engine behind a channel takes
console.log(me.links?.terms, me.links?.socials);   // Terms of Use, privacy, website and every community network (see Links)

const page = await client.creations.list({ limit: 20 });
const one = await client.creations.get(page.creations[0].creationId);

const state = await client.queue.get(queueId);       // one-shot status read
const url = client.cdn.url(one);                      // raw CDN url (public creations)
```

## Stats

Read-only account analytics (scope `read`):

```ts
const o = await client.stats.overview();               // storage, counters, streak, per-tool recents
const g = await client.stats.generations({ days: 30 }); // volume + spend by day / tool / source
const t = await client.stats.top();                    // most-used refs (with suggested config), styles, keywords
```

## Wallet data (read-only)

The `finance` namespace reads your wallet: balance, tier, staking lock,
transactions, balance/credit history. It needs a key minted **with the opt-in
`finance` scope** (off by default) — and it is strictly read-only: no deposit,
withdraw, swap or lock operation exists on the API-key surface, so a `finance`
key can see numbers but can never move funds.

```ts
const w = await client.finance.wallet();          // tokens, creditUsd, tier, pending flags
const tx = await client.finance.transactions({ limit: 20 });
const price = await client.finance.tokenPrice();  // cached $2DAI quote — only needs `read`
```

Depth: [Stats & Wallet](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/Stats-and-Wallet).

## TIXI chats (read and organise)

`client.chats` lists, searches, reads and organises your conversations with TIXI, the 2DAI assistant. It needs a key
minted **with the opt-in `chats` scope** — with `read` to list and read, with `manage` to organise. Nothing here
writes a message, creates or branches a chat, or changes its mode / NSFW setting / Extra Thinking (`thinking`: TIXI
reasons before each answer, like a prompt that starts with « tixi » in the tools), and a read writes nothing (the chat
stays « unseen » on the web).

```ts
const page = await client.chats.list({ search: 'fox', excludeNsfw: true });
const t = await client.chats.get(page.chats[0].chatId, { maxChars: 1000 }); // latest messages, oldest first
for (const m of t.messages) console.log(m.index, m.role, m.text ?? m.reply, m.card?.results?.map((r) => r.creationId));
if (t.hasMore) await client.chats.get(t.chat.chatId, { before: t.nextBefore! });  // older page

await client.chats.update(t.chat.chatId, { title: 'Neon fox', favorite: true });
const f = await client.chats.folders.create({ title: 'Clients', color: 'teal' });
await client.chats.move(t.chat.chatId, f.chatFolderId);        // 'none' / null = out of the folder
await client.chats.trash(t.chat.chatId);                       // 409 TURN_IN_PROGRESS while TIXI is replying
await client.chats.delete(t.chat.chatId);                      // for good, from the trash only
```

Also `restore`, `restoreMany`, `purge({ chatIds?, olderThanDays? })`, `emptyTrash`, and `folders.list / update /
reorder / delete`. Depth: [TIXI chats](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/TIXI-Chats).

## Studio (workflows, runs, tasks)

`client.studio` looks at, organises, runs and schedules your existing AI Pro Studio workflows. It needs a key minted
**with the opt-in `studio` scope** — with `read` to look and quote, `manage` to organise, `generate` to run and to
turn tasks on (that spends). Nothing here creates, duplicates or edits a workflow graph, and the raw graph is never
sent: `workflows.get` returns a readable summary (boxes, input boxes, issues, task, recent runs).

```ts
const { workflows } = await client.studio.workflows.list({ sort: 'last-run' });
const wf = await client.studio.workflows.get(workflows[0].workflowId);
const inputs = { [wf.inputs[0].boxId]: { text: 'a neon fox' } };   // this run only, never saved

const quote = await client.studio.runs.quote(wf.workflow.workflowId, { inputs });   // free
console.log(quote.totalUsd, quote.upTo, quote.errors);

const run = await client.studio.runs.run(wf.workflow.workflowId, { inputs, maxCostUsd: 1 });
const done = await client.studio.runs.waitFor(run.runId);    // any end status; inspect done.status
console.log(done.status, done.netCostUsd, done.outputs.map((o) => o.creationId));

await client.studio.tasks.create({ workflowId: wf.workflow.workflowId, trigger: { kind: 'daily', time: '09:00', timeZone: 'Europe/Paris' } });
```

- Every paid step of a run is charged **through the key** that started it: its spend cap, its Usage. One live run
  per workflow: a second one throws `RunInProgressError` with the live `runId`, uncharged. `maxCostUsd` refuses a
  run whose quote is above it (`CostAboveMaxError`), and during the run a paid step that would pass it is not charged:
  the run stops, resumable (a resume's own `maxCostUsd` counts from the resume).
- A task is **on by default**, like on the web, and spends on its own schedule within its daily cap — not the key's.
- `FolderGoneError`: a box files into a deleted Cloud collection; it is fixed in the Studio editor.

Also `workflows.update / move / trash / restore / delete / batch / emptyTrash`, `runs.get / list / cancel / resume`,
`tasks.list / get / update / delete` and `folders`. Depth:
[Studio](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/Studio).

Bot, community and partner keys (keys with a policy) are refused on chats, Studio and the `finance` routes, whatever
their scopes (`KeyPolicyForbiddenError`, 403 `KEY_POLICY_FORBIDDEN`).

## Error handling

Every failure throws a typed error you can branch on:

```ts
import { InsufficientCreditError, SpendLimitError, NsfwRejectedError, ApiError } from '2dai-cloud-sdk';

try {
  await client.generate.image({ prompt: '…' });
} catch (err) {
  if (err instanceof InsufficientCreditError) console.log('Top up:', err.deficitUsd);
  else if (err instanceof SpendLimitError) console.log('Key cap hit at', err.spendLimitUsd);
  else if (err instanceof NsfwRejectedError) console.log(err.message, err.termsUrl);
  else if (err instanceof ApiError) console.log(err.code, err.httpStatus);
  else throw err;
}
```

Once a submit is accepted, every error the wait throws carries `err.queueId` (see [Generating](#generating)): the job
is still yours and may be charged — collect it with `queue.waitFor`, never submit it again.

Other errors: `AuthError`, `ScopeError`, `TierError`, `QueueLimitError`,
`RateLimitError`, `ValidationError` (with `DurationError` for 400 `INVALID_DURATION`, whose
`allowed` lists the lengths of the channel), `NotFoundError`, `GenerationFailedError`,
`TimeoutError`, `GenerationPausedError` (503 `GENERATION_PAUSED`, a short maintenance: retry later),
`KeyPolicyQualityError` / `KeyPolicyDurationError` (403, the key's own caps: `maxQuality` and `kind`,
`maxVideoDurationSec`), `KeyPolicyForbiddenError` (403, a bot / community / partner key on chats, Studio or
`finance`), and for chats and Studio `RunInProgressError` (`runId`), `CostAboveMaxError` (`costUsd`, `maxCostUsd`),
`FolderGoneError` (`boxId`, `boxIds`), `TurnInProgressError`, `StudioPausedError` (503),
`GraphEditNotAllowedError` / `UnsupportedFieldError` (400, nothing written). All extend `ApiError` (`.code`,
`.httpStatus`, `.details`). A `ScopeError` names every scope the route needs in `requiredScopes`.
A `GenerationFailedError` (and a failed `QueueState`) also carries `errorCode` to
branch on (`CAPACITY_FULL`, `EXPIRED`, `GENERATION_TIMEOUT`, …) and `errorMessage`,
a readable sentence you can show as is.
A `TierError` names the tier that opens what was asked (`requiredTier`, `requiredTierName`)
and ships a ready sentence in `message` (for example "… opens at Holder. Upgrade your tier…");
`family` (`'video'` / `'image'`), `channel` and `engine` say where it was refused; nothing was charged.

A **moderation refusal** (`NsfwRejectedError`: 403 `NSFW_REJECTED` on a prompt or an upload,
`NSFW_REFS_BLOCKED` on a reference image) charges nothing and carries the reason and the Terms of Use:
`message` is one sentence per category, never your prompt, ending with « See the Terms of Use. »;
`category` names the prohibited category when the server knows it (`politics`, `graphic_harm`, …);
`termsUrl` is the absolute link `https://www.2dai.io/terms`. Show `message` with the link; do not resubmit
the same content. `category` and `termsUrl` live on `ApiError`, so any error class reads them (`undefined`
when the error is not a refusal); `blockedCreationIds` lists the refused references.

The **content rating** (`nsfwRate`) reads SFW (0, safe for everyone, children of 12 and under included), SFW 13+ (0.4,
safe for teens and up and changing nothing: a little more skin with nothing sexy, a kiss, men's swimwear, a horror
image, a realistic firearm held but not pointed, a fight with no injury, alcohol or smoking), Suggestive (0.6, an adult
audience but safe for work: women's swimwear, lingerie, also a real-looking woman in nightwear, a real-looking mermaid or a cabaret costume,
while the same covered scene drawn as anime is 0), Near-nude (0.8) and Adult NSFW (0.99), both not safe for work, and
Prohibited (1). A **content-rated** result is not an error: a creation with `nsfwFlagged: true`
(`nsfwRate` 0.8 or 0.99) completed and was charged, but it stays masked in the
owner's drive, is left out of public feeds and cannot be published
(`NSFW_NOT_PUBLISHABLE`). Show the creation to your user (`creations.get(id)`, or the
2DAI cloud drive) rather than retrying. Only `NSFW_MAX_EXCEEDED` (platform ceiling)
discards the output — nothing is charged, reword the prompt. Details: [Content rating](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/Generating#content-rating).

## The 2DAI stack

2DAI runs its own models, and unlike others, we don't resell model access.
All our models originate from the open-source community or our own R&D — we
then disassemble, modify, fine-tune and optimize them to align with our legacy
and **2DAI❤️ART** lines. They also run on our own private cloud network.

`me().modelChannels` / `me().modelLabels` name the engine behind each channel
(`videoModel` / `imageModel`), and `me().channels` says what it takes; every rule of a
channel follows that engine. The `next` channels are kept for the next engine.

The prompt rewriter (the "TIXI" pass that expands short prompts before
generation) is our own in-house LLM — same rule: not re-sold third-party
model access. Depth:
[About the Models](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/About-the-Models).

## Not on JavaScript? Use the REST API

Everything below is plain HTTP — the SDK is a convenience layer, not a gate.
Base URL `https://api.2dai.io/v1` (the old `https://dapp.2dai.io:444/v1` keeps working), bearer auth, JSON in and
out.
Generation is asynchronous: submit, then poll.

```bash
# 1 · submit → returns a queueId
curl -X POST https://api.2dai.io/v1/generate/image \
  -H "Authorization: Bearer $TWODAI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"a lighthouse at dusk"}'

# 2 · poll until status is completed, then GET https://api.2dai.io + downloadUrl
#     (not under /v1) with the same bearer
curl https://api.2dai.io/v1/queue/$QUEUE_ID \
  -H "Authorization: Bearer $TWODAI_API_KEY"
```

| Method | Endpoint | Scope | What |
|---|---|---|---|
| GET | `/v1/me` | `read` | Account, credit, key scopes |
| POST | `/v1/generate/image` | `generate` | Text → image |
| POST | `/v1/generate/image-with-refs` | `generate` | Character ref (face photos lock the face), style transfer, smart edit |
| GET | `/v1/artistic-styles` | `read` | The curated artistic styles |
| POST | `/v1/generate/artistic-style` | `generate` | Artist Painter: paint in an artistic style |
| POST | `/v1/generate/wallpaper` | `generate` | Wallpaper-resize (priced by dimension) |
| POST | `/v1/generate/video` | `generate` | Still → video |
| POST | `/v1/generate/similar` | `generate` | Re-run a stored creation |
| POST | `/v1/uploads` | `generate` | Upload media (multipart) |
| GET | `/v1/uploads/check-duplicate` | `read` | md5 pre-flight dedup probe |
| GET | `/v1/queue/:queueId` | `read` | Poll a generation (a completed one carries its `creation`) |
| GET | `/v1/queue?ids=a,b,c` | `read` | Poll up to 50 generations at once |
| POST | `/v1/queue/:queueId/cancel` | `generate` | Cancel a pending generation (refunds) |
| GET | `/v1/creations` | `read` | List / search your drive (lenses + filters); `POST` takes the same params in the body |
| GET | `/v1/creations/:id` | `read` | One creation, full detail |
| GET | `/v1/feed` | `read` | The cross-user public feed |
| POST | `/v1/creations/:id/move` \| `/trash` \| `/restore` \| `/like` | `manage` | Organise |
| POST | `/v1/creations/:id/clone` | `manage` | Byte-identical copy (images only) |
| POST | `/v1/creations/:id/flag-nsfw` | `manage` | Mark a creation NSFW |
| POST | `/v1/creations/:id/explain-nsfw` \| `/score-face-ref` \| `/score-character-ref` | `generate` | Why it was flagged, reference scores (cached) |
| POST | `/v1/creations/reorder` \| `/batch` | `manage` | Reorder / bulk actions |
| DELETE | `/v1/creations/:id` | `manage` | Permanent delete (trash first) |
| POST | `/v1/creations/:id/publish` \| `/unpublish` | `publish` | Public feed |
| GET/POST/PATCH/DELETE | `/v1/folders` | `read` / `manage` | Folders |
| GET/POST/PATCH/DELETE | `/v1/folder-groups` | `read` / `manage` | Sidebar folder groups |
| GET | `/v1/stats/overview` \| `/generations` \| `/top` | `read` | Account analytics |
| GET | `/v1/wallet*`, `/v1/account/tier` | `finance` | Read-only wallet data |
| GET | `/v1/chats` \| `/v1/chats/:chatId` | `chats` + `read` | List / read TIXI chats |
| PATCH/POST/DELETE | `/v1/chats/:chatId` (`/move`, `/trash`, `/restore`), `/v1/chats/trash/*` | `chats` + `manage` | Organise chats, trash, purge |
| GET/POST/PATCH/DELETE | `/v1/chats/folders`, `/v1/studio/folders` | `chats` / `studio` + `read` / `manage` | Chat and Studio folders |
| GET | `/v1/studio/workflows` \| `/:workflowId`, `/v1/studio/runs` \| `/:runId`, `/v1/studio/tasks` | `studio` + `read` | Workflows, runs, tasks |
| POST | `/v1/studio/workflows/:workflowId/quote` | `studio` + `read` | Free quote of a run |
| POST | `/v1/studio/workflows/:workflowId/run`, `/v1/studio/runs/:runId/cancel` \| `/resume` | `studio` + `generate` | Run, stop, resume |
| PATCH/POST/DELETE | `/v1/studio/workflows/:workflowId` (`/move`, `/trash`, `/restore`), `/batch`, `/trash/empty` | `studio` + `manage` | Organise workflows |
| POST/PATCH/DELETE | `/v1/studio/tasks` \| `/:taskId` | `studio` + `generate` / `manage` | Tasks |
| GET | `/v1/tiers`, `/v1/token/price` | `read` | Tier catalogue, cached token quote |
| GET | `/cdn/file/:cdnId` | `read` | Download bytes (`?s=512` for a preview) |

Full request/response shapes, every error code and the limits are documented in
the **[REST API reference](https://github.com/2DAICommunity/2dai-cloud-sdk/wiki/REST-API)**.

## Configuration

```ts
new Client({
  apiKey: '2dai_sk_…',   // required
  baseUrl,               // default 'https://api.2dai.io' (the old 'https://dapp.2dai.io:444' keeps working)
  timeoutMs,             // per-request network timeout, default 60000 (an upload gets at least 180000)
  maxRetries,            // retries of a read (GET, Studio quote) on 429 / 5xx / network errors, default 2
  fetch,                 // inject a custom fetch
  integration,           // 'sdk' (default) | 'mcp' | 'telegram' — official 2DAI integrations
  integrationVersion,    // that integration's own semver, e.g. '1.4.0'
});
```

`integration` is a closed set rather than a free-form User-Agent, and you should
leave it alone: the server stamps each creation's `source` from it, and the
dashboard reads `source` to fill its SDK / MCP collections and label where a row
came from. `'mcp'` is reserved for the official 2DAI MCP server and `'telegram'` for
the official Telegram bot (its video stops at `high`); anything you build reports as
`sdk`. `integrationVersion` must be a real `1.2.3`; a malformed value is replaced by
`0.0.0` rather than omitted, so the token still attributes.

Only reads are retried (every GET, and a Studio quote, which writes nothing): up to `maxRetries` more attempts on
429 / 5xx / network errors, each waiting the server's `Retry-After` (capped at 15 s) or a short exponential backoff.
Writes are sent once: generation submits above all (they may charge). The server itself de-duplicates an identical submit within
~5 s (`409 IDEMPOTENT_RETRY`, nothing charged twice), and a hex `clientToken` you pass sets that window explicitly.
That 409 carries the first job's `queueId` (server 2.15.7+): a waiting call that sent its own `clientToken` follows
that job instead of throwing; without one it throws, with `err.queueId`. To run several identical generations at
once, give each call its own `clientToken`.

## License

MIT

## Links

- **Website** — [www.2dai.io](https://www.2dai.io)
- **Terms of Use** — [www.2dai.io/terms](https://www.2dai.io/terms) · **Privacy policy** — [www.2dai.io/privacy](https://www.2dai.io/privacy)
- **Telegram** — [t.me/Token2dAI](https://t.me/Token2dAI) · chat, the free /gen bot, support
- **X** — [@2DAICommunity](https://x.com/2DAICommunity) · news, launches, drops
- **Instagram** — [@2dai.io](https://www.instagram.com/2dai.io/) · art and series
- **YouTube** — [@2DAICommunity](https://www.youtube.com/@2DAICommunity) · videos and sagas
- **Reddit** — [r/2DAI](https://www.reddit.com/r/2DAI/)
- **TikTok** — [@2daicommunity](https://www.tiktok.com/@2daicommunity) · short clips
- **$2DAI on Base** — [chart on Dexscreener](https://dexscreener.com/base/0x2b5963f06eb366ecd7c669efde258860cc9b90d4) · stake for tiers & daily credit airdrops
- **MCP server** — [2dai-mcp-server](https://www.npmjs.com/package/2dai-mcp-server) turns Claude, Cursor, VS Code, Codex, Gemini CLI, Cline, Devin Desktop (formerly Windsurf) and other MCP apps into 2DAI clients
- **GitHub** — [2DAICommunity](https://github.com/2DAICommunity)

The same links come from the API, so an app shows them without hard-coding them:

```ts
const { links } = await client.me();
links?.terms;    // 'https://www.2dai.io/terms'
links?.privacy;  // 'https://www.2dai.io/privacy'
for (const s of links?.socials ?? []) console.log(s.name, s.url);  // Telegram, X, Instagram, YouTube, Reddit, TikTok
```
