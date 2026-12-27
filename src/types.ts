// Public types mirroring the 2DAI /v1 REST surface. Field names match the
// server payloads, except `outputCdnId` is surfaced as `cdnId` and relative
// `/cdn/file/...` paths are surfaced as absolute `downloadUrl`s.

/** A key's scopes. `finance`, `chats` and `studio` are opt-in areas, never in a key's defaults, and each works with a
 *  verb: `chats` + `read` lists and reads TIXI chats, `chats` + `manage` organises them; `studio` + `read` looks at
 *  workflows, runs and tasks, `studio` + `generate` runs workflows and turns tasks on (it spends), `studio` + `manage`
 *  organises. Scopes are fixed when a key is minted. */
export type Scope = 'read' | 'generate' | 'manage' | 'publish' | 'finance' | 'chats' | 'studio';

export interface KeyContext {
  keyId: string;
  label: string;
  scopes: Scope[];
  /** null = uncapped (the account's main credit is the only limit). */
  spendLimitUsd: number | null;
  spentUsd: number;
  /** Model channels this key may submit to. A key without a policy reaches every channel;
   *  a bot-policy key reaches `default` only unless its policy lists `next`. */
  modelChannels?: Array<'default' | 'next'>;
  /** Image quality ceiling of the key's policy, when it has one: an image preset above it is a 403 `KEY_POLICY_QUALITY`
   *  (`KeyPolicyQualityError`), uncharged. Video reads `maxVideoQuality`. Absent = the tier is the only gate. */
  maxQuality?: string;
  /** Effective video quality ceiling of this request: the policy's video cap (its `maxQuality` when it sets none), and
   *  `high` at most for a bot key (community mode) and for the Telegram bots. A video preset above it is a 403
   *  `KEY_POLICY_QUALITY`; `'auto'` and `generate.similar` are brought under it. Absent = no ceiling beyond the tier. */
  maxVideoQuality?: string;
  /** Longest clip this key may submit, in seconds: a longer `duration` is a 403 `KEY_POLICY_DURATION`
   *  (`KeyPolicyDurationError`), uncharged; an omitted one is clamped under it. Absent = the tier is the only gate. */
  maxVideoDurationSec?: number;
}

/** `GET /v1/me` — identity, balance, tier, and the calling key's context. */
export interface Account {
  userId: string;
  username?: string;
  creditUsd: number;
  tier: string;
  /** Whether the account's tier (Holder+/tier2+) may turn OFF the 2DAI
   *  watermark on downloads/deliveries. Below the gate it is forced on. */
  canDisableWatermark?: boolean;
  /** Tier-gated caps on the ultra / ultimate presets, read on the ladder of the engine behind the default channel.
   *  `qualities` carries the full picture: every preset of both channels with `allowed` resolved. */
  quality?: { ultraImage: boolean; ultraVideo: boolean; ultimateImage: boolean; ultimateVideo: boolean };
  /** Every quality preset per channel, on the ladder of the engine behind that channel, with this account's access
   *  resolved (`allowed`) and the platform's everyday pick (`recommended`). `image` / `video` = the default channel. */
  qualities?: { image: QualityPreset[]; video: QualityPreset[];
    /** Video presets of the `next` channel (`videoModel: 'next'`); empty while that channel is closed. */
    videoNext?: QualityPreset[];
    /** Image presets of the `next` channel (`imageModel: 'next'`), same ids as `image`; `allowed` also resolves the
     *  channel's tier gate and the key's channel policy. Empty while that channel is closed. */
    imageNext?: QualityPreset[] };
  /** The clip lengths the default channel accepts, in exact seconds, on the ladder of the engine behind it, with this
   *  account's tier lock and the key's `maxVideoDurationSec` resolved: submit an unlocked `value` as `duration`. Any
   *  other length is a 400 `INVALID_DURATION` (`DurationError`), uncharged. */
  videoDurations?: VideoDurationOption[];
  /** Duration used when a request on the default channel omits `duration`. */
  defaultVideoDuration?: number;
  /** Whether this account's tier may generate video at all. When false every video duration is locked and every
   *  video preset is not allowed. */
  canUseVideo?: boolean;
  /** Duration used when a `videoModel: 'next'` request omits `duration`. Absent while the `next` channel is closed. */
  defaultVideoDurationNext?: number;
  /** Same as `videoDurations`, for the `next` channel (`videoModel: 'next'`). Empty while that channel is closed. */
  videoDurationsNext?: VideoDurationOption[];
  /** Whether this account may submit on the image `next` channel right now (`generate.image({ imageModel: 'next' })`):
   *  the channel is open (`modelChannels.image.next`), the account's tier opens it and the calling key reaches `next`.
   *  When false the submit is a 400 `IMAGE_MODEL_UNAVAILABLE`, a 403 `TOOL_NOT_ALLOWED_FOR_TIER` or a 403
   *  `KEY_POLICY_CHANNEL`, and every `qualities.imageNext` preset is not allowed. */
  canUseImageNext?: boolean;
  /** Engine id behind each model channel (`'gen8'`, …; `null` = channel closed). Every rule of a channel — presets,
   *  lengths, references, sound, price — follows the engine behind it, so read them here rather than assuming them. */
  modelChannels?: { video: { default: string | null; next: string | null }; image: { default: string | null; next: string | null } };
  /** Display names of the engine behind each channel (`null` = channel closed), e.g.
   *  `{ engine: 'gen8', family: 'Gen8', label: 'Gen8.2' }`. Name the engines from here instead of hard-coding them. */
  modelLabels?: { video: { default: ModelLabel | null; next: ModelLabel | null }; image: { default: ModelLabel | null; next: ModelLabel | null } };
  /** What the engine behind each channel takes, with this account's access resolved (`null` = channel closed;
   *  server ≥ 2.9.0). The flat keys above stay valid and carry the same values (`channels.video.default.qualities` =
   *  `qualities.video`, `.durations` = `videoDurations`, `channels.video.next.durations` = `videoDurationsNext`, …);
   *  read `channels` for what the flat keys do not say: reference cap, sound, aspect ratio, frame rate. */
  channels?: {
    video: { default: AccountVideoChannel | null; next: AccountVideoChannel | null };
    image: { default: AccountImageChannel | null; next: AccountImageChannel | null };
  };
  /** Longest prompt (and negative prompt) the generate calls accept for this account, in characters — it follows the tier. */
  promptMaxChars?: number;
  /** The first tier that raises `promptMaxChars`, when there is one. */
  promptMaxCharsNext?: { tier: string; max: number };
  key: KeyContext;
  /** Public 2DAI links, absolute https URLs: the website, the Terms of Use, the privacy policy and every community
   *  network the site lists. Absent on older servers. */
  links?: PlatformLinks;
  /** The style ids `generate.image` (`styles.image`) and `generate.video` (`styles.video`) accept, with their names —
   *  the same list as the site's pickers; `'auto'` is accepted too. Absent on servers before 2.16.1. */
  styles?: { image: StyleInfo[]; video: StyleInfo[] };
  /** Studio for this account: open or not, counts and limits. Only sent to a key with the `studio` scope and no key
   *  policy. */
  studio?: StudioAccount;
}

/** One style of `Account.styles`: pass `id` as `style`. */
export interface StyleInfo {
  id: string;
  name: string;
  /** A short description of the look. */
  description: string;
}

/** Public 2DAI links, as `GET /v1/me` sends them in `links`. Every URL is absolute (https). */
export interface PlatformLinks {
  /** The website, `https://www.2dai.io`. */
  website: string;
  /** The Terms of Use every account accepts, `https://www.2dai.io/terms`: the link a moderation refusal carries
   *  (`ApiError.termsUrl`). */
  terms: string;
  /** The privacy policy, `https://www.2dai.io/privacy`. */
  privacy: string;
  /** Every 2DAI community network, in the order the site lists them (Telegram first). */
  socials: SocialLink[];
}

/** One 2DAI community network of `PlatformLinks.socials`. */
export interface SocialLink {
  /** `'telegram'`, `'x'`, `'instagram'`, `'youtube'`, `'reddit'`, `'tiktok'` today; more may come. */
  id: string;
  /** Display name: `'Telegram'`, `'X'`, `'Instagram'`, … */
  name: string;
  /** What is there, in a few words (`'Chat, free /gen bot, support'`). */
  description: string;
  /** Absolute https URL. */
  url: string;
}

/** The engine behind a model channel, as `GET /v1/me` names it in `modelLabels`. */
export interface ModelLabel {
  /** Engine id, the value `modelChannels` carries (`'gen7'`, `'gen8'`, …). */
  engine: string;
  /** Family name shown on the studio's engine tabs (`'Gen8'`). */
  family: string;
  /** Versioned name used everywhere else (`'Gen8.2'`). */
  label: string;
}

/** One clip length of a video channel, as `GET /v1/me` lists it (`videoDurations`, `channels.video.*.durations`). */
export interface VideoDurationOption {
  /** Exact seconds: submit it as `duration`. */
  value: number;
  label: string;
  /** true when this account's tier or the key's `maxVideoDurationSec` refuses it (submit would 403). */
  locked: boolean;
  recommended?: boolean;
}

/** The engine behind one model channel, as `GET /v1/me.channels` describes it. */
export interface AccountChannelBase {
  /** Engine id (`'gen8'`, …), the value `modelChannels` carries for this channel. */
  engine: string;
  /** Family name (`'Gen8'`). */
  family: string;
  /** Versioned name (`'Gen8.2'`). */
  label: string;
  /** Long name, when the server sends it (`'Gen8.2 video'`, `'Gen8.2 images'`). */
  displayName?: string;
  /** Whether this account and key may submit on this channel right now (tier gate, key channel policy, engine access). */
  allowed: boolean;
  /** The presets of this engine with this account's access resolved (same array as the flat `qualities.*` key). */
  qualities: QualityPreset[];
  /** Reference cap: `max` counts every image the engine reads, the first frame included when `firstFrame` is true
   *  (Gen8 video: 7 = the first frame plus up to 6 `refCreationIds`; Gen8 images: 6). */
  refs: { max: number; firstFrame?: boolean };
  /** Whether `negativePrompt` is applied. */
  negativePrompt: boolean;
  /** One plain sentence on what the engine is good at, when the server sends it. */
  traits?: string;
}

/** A video channel of `GET /v1/me.channels`. */
export interface AccountVideoChannel extends AccountChannelBase {
  /** Same array as `videoDurations` (default channel) / `videoDurationsNext` (next channel). */
  durations: VideoDurationOption[];
  /** Length used when a request on this channel omits `duration`. */
  defaultDuration: number;
  /** `output`: clips carry sound; `reference`: an `audioCreationId` is read, with the `audioUse` values in `uses`. */
  audio: { output: boolean; reference: boolean; uses: Array<'music' | 'voice'> };
  /** Whether `aspectRatio` is honoured. */
  aspectRatios: boolean;
  /** Frame rate of the engine's clips (48 on Gen8 since 2026-12-26: every preset doubles the frames). A preset that
   *  differs says its own rate in `QualityPreset.outputFps`. */
  outputFps: number;
}

/** An image channel of `GET /v1/me.channels`. */
export interface AccountImageChannel extends AccountChannelBase {}

/** One quality preset as returned by `GET /v1/me` — the ladder of the engine behind the channel. */
export interface QualityPreset {
  id: string;
  name: string;
  description: string;
  /** Video presets only: the frame rate its clips come out at (48 on every Gen8 preset since 2026-12-26; 48 on Max,
   *  Ultra and Ultimate only from 2026-12-23, 24 before). Absent on image presets. */
  outputFps?: number;
  /** false when the account's tier cannot use this preset (submit would 403). */
  allowed: boolean;
  /** The platform's recommended everyday pick for this generation type. */
  recommended: boolean;
}

/** `'inProgress'` is never sent by the server (a job runs as `'processing'`); it stays in the union so existing
 *  code that names it keeps compiling. */
export type QueueStatus =
  | 'pending' | 'pendingCharge' | 'processing' | 'inProgress'
  | 'completed' | 'failed' | 'cancelled' | 'dismissed' | 'timeout' | 'expired';

/** What a non-blocking `generate.*({ wait: false })` returns immediately. */
export interface QueueTicket {
  queueId: string;
  status: QueueStatus;
  /** Present only when a non-zero charge was applied at submit time. */
  costUsd?: number;
  /** The preset the server resolved at submit — what `auto` chose, and what
   *  `costUsd` was priced on (server ≥ 2.2.25). */
  quality?: string;
  /** Video submits and similar: the effective length, in seconds; a server-derived similar may be shorter than the
   *  source when the tier or key no longer allows it. A waited result carries the creation's measured `duration`. */
  duration?: number;
}

/** `GET /v1/queue/:id` — the live state of a generation. */
export interface QueueState {
  queueId: string;
  status: QueueStatus;
  costUsd?: number;
  /** Resolved preset of the job (server ≥ 2.2.25). */
  quality?: string;
  /** Video jobs: the model channel the job was submitted on. The engine that renders it is `videoEngine`. */
  videoModel?: 'default' | 'next';
  /** Image jobs: the model channel the job was submitted on. The engine that renders it is `imageEngine`. */
  imageModel?: 'default' | 'next';
  /** Video jobs: the engine that renders the clip (`'gen7'`, `'gen8'`, …), when the server reports it. */
  videoEngine?: string;
  /** Image jobs: the engine that renders the image, when the server reports it. */
  imageEngine?: string;
  creationId?: string;
  cdnId?: string;
  downloadUrl?: string;
  /** Internal outcome string of a failed job (`CODE: detail`), kept for compatibility. */
  error?: string;
  /** Machine-readable outcome code (e.g. `CAPACITY_FULL`, `EXPIRED`, `GENERATION_TIMEOUT`,
   *  `NSFW_MAX_EXCEEDED`, `QUALITY_UNAVAILABLE`) — branch on this in code. */
  errorCode?: string;
  /** Human-readable outcome to show a person, e.g. "No capacity left right now. You weren't
   *  charged — try again soon." */
  errorMessage?: string;
  createdAt?: string;
  /** When a worker picked the job up (server ≥ 2.5.0) — absent while it is still waiting; with `createdAt`
   *  it gives the elapsed render time of a long clip. */
  startedAt?: string;
  completedAt?: string;
  /** The finished creation, as `creations.get` returns it: only on a `completed` job whose creation is still yours
   *  (trashed included, not deleted), from servers that send it (2.15.7+). */
  creation?: Creation;
}

/** `queue.getMany`: the jobs found, in the order asked, and the ids that are unknown or not yours. */
export interface QueueBatch {
  items: QueueState[];
  missing: string[];
}

/** A creation row (from `list`, `get`, or an enriched generation result). */
/** What a creation row holds. */
export type MediaKind = 'image' | 'video' | 'audio';

export interface Creation {
  creationId: string;
  prompt?: string;
  /** Vision-derived description (owner rows carry the short form when set). */
  description?: string;
  toolKind?: string;
  /** Artist Painter — the curated artistic style the work was painted in. */
  artisticStyleName?: string;
  style?: string | null;
  quality?: string;
  /** Versioned model that rendered the creation, e.g. `'gen8.2'` or `'gen7.2'` (older Gen8 rows keep the version that
   *  rendered them, `'gen8.1'` or `'gen8.0'`). */
  aiModel?: string;
  /** Video rows: the model channel the clip was submitted on. A channel can change engine: classify history by
   *  `videoEngine` (or `aiModel`), not by channel. */
  videoModel?: 'default' | 'next';
  /** Image rows: the model channel the image was submitted on. Classify history by `imageEngine` (or `aiModel`). */
  imageModel?: 'default' | 'next';
  /** Generated video rows: the engine that rendered the clip (`'gen7'`, `'gen8'`, …). Absent on uploads and on
   *  older servers. */
  videoEngine?: string;
  /** Generated image rows: the engine that rendered the image. Absent on uploads, extracted frames and older servers. */
  imageEngine?: string;
  cdnId?: string;
  downloadUrl?: string;
  width?: number;
  height?: number;
  /** What the row holds: an `'image'`, a `'video'` clip, or an `'audio'` upload (an audio reference for a clip). */
  mediaKind?: MediaKind;
  /** Seconds, measured on the file — video clips and audio uploads only. */
  duration?: number;
  /** The file carries sound: a clip rendered with sound, or an uploaded audio file. */
  hasAudio?: boolean;
  isUploaded?: boolean;
  /** Origin of the creation: 'web' (studio), 'sdk', 'mcp', 'api' (raw
   *  REST) or 'bot' (the official Telegram bot); imported rows carry 'legacy' or
   *  'gen6'. Powers the dashboard's SDK / MCP cloud collections. */
  source?: string;
  /** True for byte-identical duplicates made with `creations.clone`. Only set
   *  when the server actually sent the flag (single-creation fetches). */
  isCloned?: boolean;
  /** The ORIGIN of a clone — chains are flattened server-side, so a
   *  clone-of-a-clone still points at the original creation. */
  clonedFromCreationId?: string;
  /** Containing folder, or null/absent at the drive root (owner-only). */
  folderId?: string | null;
  inTrash?: boolean;
  isPublicShared?: boolean;
  /** Total like count. */
  likes?: number;
  /** Whether the CALLING account has liked this creation. */
  isLiked?: boolean;
  isOwner?: boolean;
  nsfwFlagged?: boolean;
  nsfwRate?: number;
  /** Owner's username (feed / shared-folder rows). */
  username?: string;
  creationDate?: string;
  /** The untouched server payload, for fields not surfaced above. */
  raw?: Record<string, unknown>;
}

export interface CreationPage {
  creations: Creation[];
  /** 1-based page echoed by the server (offset paging). */
  page?: number;
  limit?: number;
  /** Rows in THIS page (not the collection total). */
  count?: number;
  /** Pass as `beforeDate` to fetch the next page; absent when the list is exhausted. */
  nextBeforeDate?: string;
}

/** A folder (collection) in your cloud drive. */
export interface Folder {
  folderId: string;
  title?: string;
  description?: string;
  icon?: string;
  kind?: string;
  isPublicShared?: boolean;
  isShared?: boolean;
  posterCreationId?: string;
  /** Sidebar group this folder sits in; absent when ungrouped. */
  groupId?: string;
  /** Starred in the sidebar (drives the `smart: 'favorites'` lens). */
  isFavorite?: boolean;
  createdAt?: string;
  updatedAt?: string;
  raw?: Record<string, unknown>;
}

export interface FolderPage {
  folders: Folder[];
  /** Pass as `beforeDate` to fetch the next page; absent when the list is exhausted. */
  nextBeforeDate?: string;
}

export interface FolderInput {
  title: string;
  description?: string;
  /** Create the folder inside one of YOUR sidebar groups. */
  groupId?: string;
}

export interface FolderPatch {
  title?: string;
  description?: string;
  /** A group id to move the folder into, or `null` to detach it. */
  groupId?: string | null;
  /** A creation id to pin as the folder poster, or `null` to clear it. */
  posterCreationId?: string | null;
  /** Star / unstar the folder in the sidebar. */
  isFavorite?: boolean;
}

/** A sidebar folder group (`folders.groups`). */
export interface FolderGroup {
  groupId: string;
  title: string;
  sortIndex?: number;
  collapsed?: boolean;
  /** The group's colour; absent when it has none (servers before 2.15.7 never send it). */
  color?: FolderColor;
  createdAt?: string;
  updatedAt?: string;
}

/** `folders.groups.create` with a colour. */
export interface FolderGroupInput {
  /** 1..40 characters (400 `INVALID_TITLE`). */
  title: string;
  /** Default: the next colour of the rotation. Another value than the palette: 400 `INVALID_COLOR`. */
  color?: FolderColor;
}

/** `folders.groups.update`: at least one field (400 `NO_UPDATES`). */
export interface FolderGroupPatch {
  title?: string;
  color?: FolderColor;
}

/** `folders.groups.list` options. */
export interface FolderGroupListOptions {
  /** Default `index` (the sidebar's drag order, then title). */
  sort?: FolderSort;
  signal?: AbortSignal;
}

/** `folders.groups.list` took a bare `AbortSignal` before it had options; both forms work. */
export type FolderGroupListArg = AbortSignal | FolderGroupListOptions;

/** A creation id, or any object carrying one (Creation / QueueState / result). */
export type CreationRef = string | { creationId?: string };

/** A temporary download link (server ≥ 2.18.6): `url` needs NO header — hand it to a person (a click downloads the
 *  file) or fetch it from any tool. One file, `maxDownloads` downloads (3) until `expiresAt` (10 minutes); every
 *  download re-checks the key, the account and the file. Only for files the key's account owns, shares or reaches as
 *  staff. Then 410 (used up or expired): ask a new one. */
export interface DownloadLink {
  /** Absolute link on the client's `baseUrl`. */
  url: string;
  /** The same, relative to the API origin (`/cdn/dl/<token>`). */
  path: string;
  /** ISO time after which the link answers 410. */
  expiresAt: string;
  maxDownloads: number;
  /** The 2DAI watermark is stamped on the bytes (audio never is). */
  watermark: boolean;
  cdnId: string;
  creationId?: string;
}

export interface DownloadLinkOptions {
  /** Stamp the 2DAI watermark (default true). `false` needs the tier's `canDisableWatermark` (Holder and up):
   *  below it, 403 `WATERMARK_NOT_ALLOWED_FOR_TIER` (`TierError`). Ignored for sound files. */
  watermark?: boolean;
  signal?: AbortSignal;
}

/** Move destination: a folder id, or `null` / `'root'` to detach to the drive root. */
export type MoveTarget = string | null;

/** The resolved result of `generate.*({ wait: true })` — a finished creation
 *  plus the originating queue id and charge. */
export interface GenerationResult extends Creation {
  queueId: string;
  costUsd?: number;
}

/** `'9:19.5'` = phone full screen: fills a modern phone (iPhone, Galaxy S) edge to edge; `'9:16'` stays the Reels / Stories shape. */
export type AspectRatio = '1:1' | '16:9' | '21:9' | '9:16' | '4:3' | '3:4' | '3:2' | '2:3' | '9:19.5';

export interface ImageParams {
  prompt: string;
  /** Which image channel: `'default'` (default) or `'next'`, the channel kept for the next image engine. Each channel
   *  runs the engine `me().modelChannels.image` names (`me().modelLabels` for display) and follows that engine's
   *  presets (`me().qualities.image` / `.imageNext`), reference cap and price. `'next'` is tier-gated
   *  (`me().canUseImageNext`; 403 `TOOL_NOT_ALLOWED_FOR_TIER` otherwise) and answers 400 `IMAGE_MODEL_UNAVAILABLE`,
   *  uncharged, with a `message`, while it is closed. Every reference adds a surcharge. */
  imageModel?: 'default' | 'next';
  /** Style id, or `'auto'` (default) to let the server pick one from the prompt. */
  style?: string;
  /** Quality id, or `'auto'` (default) to let the server pick by tier. */
  quality?: string;
  /** Preset → width/height at ~1MP, or `'auto'` to let the 2DAI prompt
   *  agent pick the best-fitting ratio server-side (portrait for standing
   *  characters, wide for landscapes…). Ignored if width/height are given. */
  aspectRatio?: AspectRatio | 'auto';
  width?: number;
  height?: number;
  /** Things to avoid. Optional — applied by the Gen8 image engine at every preset (the field is accepted on every
   *  channel). */
  negativePrompt?: string;
  /** Rewrite the prompt with **TIXI**, the 2DAI prompt agent, before it reaches
   *  the image model (default `false`).
   *
   *  TIXI is an LLM that turns a short brief into a full image-gen prompt:
   *  it fills in camera, lens and lighting, sets composition and framing,
   *  anchors the style, and groups related details together (scattering them
   *  is what produces anatomy errors). `"a warrior"` becomes a paragraph.
   *
   *  Costs ~2 s of extra latency and nothing in credit. Best for short or
   *  vague briefs; leave it off when you have already written a precise prompt
   *  and want it honoured verbatim.
   *
   *  Your text is never discarded — the returned `Creation.prompt` is still what
   *  you sent, and TIXI's rewrite is in `raw.finalPrompt`.
   *
   *  Not a free-for-all switch across the API: character-ref and
   *  wallpaper-resize always run TIXI (their directives depend on it), and on
   *  `generate.video` the flag only matters with `style: 'raw'` — every other
   *  video style runs TIXI anyway. */
  enhanced?: boolean;
  allowNSFW?: boolean;
  /** Soft-conditioning reference creations, up to the cap of the engine behind the channel
   *  (`me().channels.image.<channel>.refs.max`; 6 on the Gen8 image engine). The cap is strict — 400 `TOO_MANY_REFS` (`max`, `got`) before any charge. Each reference adds a
   *  surcharge. */
  refCreationIds?: string[];
  /** Idempotency token, hex `[0-9a-f]{1,64}`. A repeat answers 409 `IDEMPOTENT_RETRY` with the first job's `queueId`
   *  and a waiting call follows that job. Omitted: the server still refuses an identical submit within ~5 s, and the
   *  call throws instead of following; send a distinct token per call to run several identical generations at once. */
  clientToken?: string;
  /** Official bot integrations only — see {@link TelegramAuthor}. */
  telegramUser?: TelegramAuthor;
}

/** Since 3.0.0 `'face-ref'` is gone (400 `INVALID_TOOL`): Face Reference was merged into
 *  `'character-ref'`, which keeps the exact same face when the references are face photos. */
export type RefTool = 'character-ref' | 'style-transfer' | 'smart-edit';

export interface RefParams {
  tool: RefTool;
  /** character-ref: identity refs (≤6) — face shots, full-body shots or a
   *  character sheet of the same character; face photos lock the exact same
   *  face, the prompt drives outfit, pose and scene. style-transfer: style-source
   *  refs (≤6). smart-edit: refs[0] = the image to EDIT (+ up to 5 support
   *  refs, ≤6 total); `prompt` is the edit instruction. All three render on the
   *  Gen8 image engine, which reads every reference natively. Optional ONLY for
   *  `character-ref` through an official community bot key whose character is
   *  registered on the platform — the server supplies that character's identity
   *  refs; every other key and tool requires refs. */
  refCreationIds?: string[];
  prompt?: string;
  quality?: string;
  /** Output shape. `'auto'` (server picks the best-fitting ratio) applies to
   *  `character-ref` only — `smart-edit` and `style-transfer`
   *  derive their dims from the source ref, so `'auto'` there is ignored. */
  aspectRatio?: AspectRatio | 'auto';
  width?: number;
  height?: number;
  allowNSFW?: boolean;
  /** style-transfer only — what to extract (default `'style'`). */
  extractionDirective?: string;
  clientToken?: string;
  /** Official bot integrations only — see {@link TelegramAuthor}. */
  telegramUser?: TelegramAuthor;
}

/** A curated artistic style available to `generate.artisticStyle` (from `artisticStyles.list()`). */
export interface ArtisticStyle {
  artisticStyleId: string;
  title: string;
  /** Short public line shown under the style in the studio's picker. */
  blurb?: string;
  /** The creation shown as the vignette (the style's poster, or any image of the style). */
  thumbnailCreationId?: string;
  /** Vignette file id — fetch its bytes with `cdn.fetch` / `cdn.url`. */
  thumbnailCdnId?: string;
  thumbnailCdnExt?: string;
  raw?: Record<string, unknown>;
}

export interface ArtisticStyleParams {
  /** Your subject. Optional when at least one subject ref is given. */
  prompt?: string;
  /** An `artisticStyleId` from `artisticStyles.list()`, or `'auto'` (default) to let the
   *  server pick the best-matching artistic style for the prompt. */
  artisticStyleId?: string;
  /** Optional subject images (≤ 6) to place into the artistic style. */
  refCreationIds?: string[];
  /** Quality id, or `'auto'` (default) to let the server pick by tier. */
  quality?: string;
  /** Output shape preset (no `'auto'` here — the style pass owns the framing). */
  aspectRatio?: AspectRatio;
  width?: number;
  height?: number;
  allowNSFW?: boolean;
  clientToken?: string;
  /** Official bot integrations only — see {@link TelegramAuthor}. */
  telegramUser?: TelegramAuthor;
}

export interface WallpaperParams {
  /** The creation to expand/resize into the target dimension. */
  inputCreationId: string;
  /** Target wallpaper dimension id — drives pricing server-side. Landscape: `'standard'` (4:3), `'photo'` (3:2),
   *  `'widescreen'` (16:9), `'ultrawide'` (21:9), each with its own price. Also accepted, at the `'standard'` price:
   *  `'square'`, `'portraitphoto'`, `'portraitstandard'`, `'portraitwidescreen'`, `'phonefullscreen'`. Any other id is
   *  refused before any charge: 400 `INVALID_DIMENSION`, with `message` and `allowed`. Quality is forced to Ultra. */
  dimension: string;
  /** Up to 3 extra soft-conditioning references. */
  refCreationIds?: string[];
  prompt?: string;
  allowNSFW?: boolean;
  clientToken?: string;
  /** Official bot integrations only — see {@link TelegramAuthor}. */
  telegramUser?: TelegramAuthor;
}

export interface VideoParams {
  prompt: string;
  /** The first frame: the creation the clip starts from. */
  inputCreationId: string;
  /** Which video channel: `'default'` (default) or `'next'`, the channel kept for the next video engine. Each channel
   *  runs the engine `me().modelChannels.video` names (`me().modelLabels` for display) and follows that engine's
   *  lengths, presets, references, sound and price, all listed by `me()`. `'next'` answers 400
   *  `VIDEO_MODEL_UNAVAILABLE`, uncharged, with a `message`, while it is closed. */
  videoModel?: 'default' | 'next';
  /** More reference creations (characters, props, places) after the first frame, sent on every channel, up to the
   *  cap of the engine behind it (`me().channels.video.<channel>.refs.max` counts the first frame: the Gen8 video
   *  engine reads 7 pictures in all, so up to 6 here), each one adding a surcharge. */
  refCreationIds?: string[];
  /** Clip length in exact seconds: one `value` of `me().videoDurations` (`me().videoDurationsNext` with
   *  `videoModel: 'next'`), where the tier lock and the key's cap are resolved. Any other length is a 400 `INVALID_DURATION`
   *  (`DurationError`), uncharged, whose `allowed` lists the lengths of the channel. Omitted:
   *  `me().defaultVideoDuration`. The creation's `duration` is measured on the file, a fraction of a second longer. */
  duration?: number;
  /** Output shape: `'auto'` (the first frame's ratio, default) or 1:1, 3:2, 4:3, 16:9, 21:9, 2:3, 3:4, 9:16, 9:19.5. Sent on
   *  every channel. */
  aspectRatio?: string;
  /** Quality preset id or `'auto'`: an `allowed` id of `me().qualities.video` (`.videoNext` with `videoModel: 'next'`);
   *  `recommended` marks the everyday pick. A locked preset is a 403 `QUALITY_NOT_ALLOWED_FOR_TIER`, uncharged. */
  quality?: string;
  /** Motion style id or `'auto'`. Every video style except `'raw'` runs TIXI on the prompt (the style's
   *  guidance only exists through that rewrite); `'raw'` sends the prompt verbatim unless `enhanced` is true. */
  style?: string;
  /** Run TIXI on the prompt with `style: 'raw'`: it writes the clip's brief for the engine behind the channel (shots,
   *  pictures and, when the engine renders sound, the sound) from your idea; a prompt starting with "tixi " adds a
   *  thinking pass. Every other style already runs TIXI and cannot switch it off. No extra credit. */
  enhanced?: boolean;
  /** One of your uploaded MP3s (`uploads.audio`) as the clip's audio reference, on an engine that reads one
   *  (`me().channels.video.<channel>.audio.reference`; Gen8).
   *  It counts as one more reference for the price. 400 `AUDIO_REF_NEXT_ONLY` when the engine behind the channel
   *  renders no sound, `INVALID_AUDIO_REF` when the creation is not an audio file, 404 when it is not yours. */
  audioCreationId?: string;
  /** How the audio reference is used: `'music'` (soundtrack / sound design, the default) or `'voice'` (a voice
   *  sample the speaking character follows). Ignored without `audioCreationId`. */
  audioUse?: 'music' | 'voice';
  /** @deprecated Not sent since 3.3.1: the preset sets the frame rate (48 fps on Gen8). Kept so existing calls
   *  compile; may be removed in a future major. */
  frameInterpolation?: boolean;
  allowNSFW?: boolean;
  clientToken?: string;
  /** Official bot integrations only — see {@link TelegramAuthor}. */
  telegramUser?: TelegramAuthor;
}

/** `generate.similar` options. */
export interface SimilarOptions extends SubmitOptions {
  /** Idempotency token, hex `[0-9a-f]{1,64}`, as on the other `generate.*` methods: a second submit with the same
   *  token while the first job exists is not charged again (409 `IDEMPOTENT_RETRY`; a waiting call follows the first
   *  job instead). Omitted, a duplicate throws. Honoured by servers 2.15.7+; older ones ignore it on this route. */
  clientToken?: string;
  /** Official bot integrations only — see {@link TelegramAuthor}. */
  telegramUser?: TelegramAuthor;
}

export interface SubmitOptions {
  /** Poll to completion and return the finished creation (default true). */
  wait?: boolean;
  /** Poll interval in ms (default 2000). */
  intervalMs?: number;
  /** Give-up deadline in ms (default 900000; 3600000 for a video job, 3.9.0). A status read that fails for a moment
   *  (network, 429, 5xx) is retried until then. Past it the SDK throws `TimeoutError` with the `queueId` while the
   *  job keeps running and stays charged: collect it with `queue.waitFor`, never re-submit. */
  timeoutMs?: number;
  /** Aborts the submit, or the wait once submitted (`ABORTED`, with `queueId` when the job exists). */
  signal?: AbortSignal;
}

/** `queue.waitFor` / `studio.runs.waitFor`. */
export interface WaitOptions {
  /** Poll interval in ms (default 2000, at least 250; a Studio run: 3000, at least 500). */
  intervalMs?: number;
  /** Give-up deadline in ms (a generation: 15 min, 60 min for a clip; a Studio run: 60 min). */
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** Activity lenses — the studio's fixed collections. Same membership rules
 *  as the dashboard sidebar. `tg` = made through the official Telegram bot; `communityuploads` /
 *  `communitycreations` = what members of your community bot uploaded / generated with your key. */
export type CreationActivity =
  | 'all' | 'history' | 'uploaded' | 'likes' | 'public' | 'trash'
  | 'sdk' | 'mcp' | 'tg' | 'portfolio' | 'communityuploads' | 'communitycreations';

/** Ordering for `creations.list`. Default is newest first; only that primary
 *  ordering emits a `nextBeforeDate` cursor. */
export type CreationSort =
  | 'newest' | 'oldest' | 'updated'
  | 'size-desc' | 'size-asc' | 'type-asc' | 'type-desc';

/** Aspect-ratio buckets for `ratioFilter` — a single bucket or a
 *  comma-separated set (`'square,portrait'`). Unknown ids are dropped
 *  server-side. */
export type RatioBucket = 'square' | 'landscape' | 'portrait';

/** `likeFilter` — `'liked'` keeps the creations YOU (the key owner) liked,
 *  `'unliked'` the others. Works on every lens, shared folders included. */
export type LikeFilter = 'liked' | 'unliked';

/** The cross-cutting listing filters shared by `creations.list` and
 *  `creations.random`. The MODES are mutually exclusive — combining
 *  `activity`, `smart`, `sharedFolderId`, `groupId` or a `folderId` mode rejects with
 *  400 `CONFLICTING_FILTERS`, as does `trashed` with anything but the
 *  default listing. */
export interface CreationFilterOptions {
  /** Filter to a collection; `'root'` = ungrouped drive root. */
  folderId?: string;
  /** List the trash instead of the active library. */
  trashed?: boolean;
  /** Activity lens (studio fixed collections). */
  activity?: CreationActivity;
  /** Smart-collection lens: `'faces'`, `'videos'`, `'crop'`, `'alpha'`, or
   *  `'favorites'` (creations inside starred folders). */
  smart?: string;
  /** A folder SHARED WITH you (view access) — read-only collaborator lens. */
  sharedFolderId?: string;
  /** A folder group (the studio's sidebar groups) — one listing across every
   *  folder filed in it. Your own groups only: groups are never shared. */
  groupId?: string;
  /** Free-text search over descriptions + tags. Whole-word AND across
   *  tokens; a trailing `*` makes a token a prefix (`cur*`). Capped at
   *  128 chars / 8 tokens. */
  search?: string;
  /** Ordering override (default: newest first). */
  sort?: CreationSort;
  /** Aspect-ratio buckets — one id or a comma-separated set. */
  ratioFilter?: RatioBucket | string;
  /** Only creations at/after this date (ISO string or epoch ms). */
  from?: string | number;
  /** Only creations at/before this date (ISO string or epoch ms). */
  to?: string | number;
  /** Exclude creations already filed into a folder. Only meaningful on the
   *  history/uploaded/likes/sdk/mcp/tg activity lenses. */
  hideFiled?: boolean;
  /** Only creations BUILT FROM this creation — any reference slot or lineage
   *  parent (retry, crop, erase, clone, edit) counts, and the server expands
   *  clone families exactly like the studio's filter-by-reference lens. */
  usedRef?: CreationRef;
  /** The studio's Likes filter: only the creations you liked, or only the
   *  ones you did not. */
  likeFilter?: LikeFilter;
  /** The studio's Type filter: `'image'` (GIFs count as images), `'video'`
   *  or `'audio'` (MP3 uploads). `random()` draws images and videos only, so
   *  `'audio'` there rejects with 400 `RANDOM_NOT_SUPPORTED`. */
  mediaKind?: MediaKind;
  /** Hide NSFW creations on this call even when the account shows them
   *  (the account's own NSFW preference always applies). */
  blockNsfw?: boolean;
  signal?: AbortSignal;
}

export interface ListOptions extends CreationFilterOptions {
  /** 1..100 (default 20). */
  limit?: number;
  /** 1-based page for offset paging. Prefer the `beforeDate` cursor for
   *  deep walks — offsets get slower with depth. */
  page?: number;
  /** ISO date — return creations strictly older than this (pagination cursor). */
  beforeDate?: string;
  /** Not accepted here — use `creations.random()` for a random pick. */
  random?: never;
}

/** `creations.random` — same filters as `list`, minus paging (the sample
 *  considers the whole filtered collection). */
export type RandomOptions = CreationFilterOptions;

export interface FeedOptions {
  /** 1..48 (default 24). */
  limit?: number;
  /** 1-based page (max 1000). */
  page?: number;
  /** Include NSFW-flagged rows (you are an authenticated viewer). */
  includeNsfw?: boolean;
  signal?: AbortSignal;
}

/** A page of the cross-user public feed. Non-owner rows hide prompts. */
export interface FeedPage {
  creations: Creation[];
  page: number;
  limit: number;
  hasMore: boolean;
}

/** `creations.like` — idempotent SET, so `changed` is false on repeats. */
export interface LikeResult {
  liked: boolean;
  likeCount: number;
  changed: boolean;
}

/** `creations.flagNsfw` — manual escalation (safe → NSFW, owner-only). */
export interface NsfwFlagResult {
  nsfwFlagged: true;
  nsfwManual: string;
  nsfwRate: number;
}

/** `creations.explainNsfw` — vision-LLM "why was this flagged". */
export interface NsfwExplanation {
  explanation: string;
  /** True when served from the stored explanation (free, no LLM call). */
  cached: boolean;
  nsfwRate?: number;
  nsfwThreshold: number;
}

/** `creations.scoreFaceRef` / `scoreCharacterRef` — reference-quality score (a face shot / a
 *  character shot for `character-ref`); the studio shows the better of the two on each slot. */
export interface RefScore {
  score: number;
  scoredAt?: string;
  /** True when served from the stored score (free, no LLM call). */
  cached: boolean;
}

export type BatchAction = 'trash' | 'untrash' | 'delete';

/** `creations.batch` — rows whose state doesn't fit the action are counted
 *  in `skipped` (e.g. `delete` requires the row to already be in trash). */
export interface BatchResult {
  action: BatchAction;
  requested: number;
  processed: number;
  skipped: number;
}

/** Ordering for `folders.list` and `folders.groups.list`. Same vocabulary the studio uses; `index` is the
 *  drag-reorder order shown in the sidebar. An unknown value is read as `index`. */
export type FolderSort = 'index' | 'date-desc' | 'date-asc' | 'name-asc' | 'name-desc' | 'update-desc';

/** Pagination for `folders.list` — the same cursor contract as `ListOptions`,
 *  minus the creation filters, which have no meaning on a folder list. */
export interface FolderListOptions {
  /** 1..100 (default 20). */
  limit?: number;
  /** ISO date — return folders strictly older than this (pagination cursor).
   *  Only meaningful for the default and `date-desc` orderings; see `sort`. */
  beforeDate?: string;
  /** Ordering (default: newest first). Note the interaction with the cursor:
   *  `beforeDate` filters on the creation date, so it can only walk a
   *  date-descending sequence without skipping or repeating rows. Ask for any
   *  other ordering and you get it, but `nextBeforeDate` comes back undefined —
   *  raise `limit` instead, which at 100 covers any realistic drive. */
  sort?: FolderSort;
  signal?: AbortSignal;
}

/** `folders.list` took a bare `AbortSignal` before it was paginated; both forms
 *  still work. */
export type FolderListArg = AbortSignal | FolderListOptions;

export interface DeleteFolderOptions {
  /** Also send the folder's creations to trash (default: detach them to root). */
  trashContents?: boolean;
  signal?: AbortSignal;
}

/** An uploadable source. Node accepts `path`; both runtimes accept `data`/`base64`. */
/** External display-author for OFFICIAL bot integrations only. Requires an
 *  API key minted with `acceptExternalAuthor` (superadmin bot keys); any other
 *  key gets 403 EXTERNAL_AUTHOR_FORBIDDEN. Display-only — ownership stays on
 *  the key's account. */
export interface TelegramAuthor {
  id: number;
  username?: string;
  first_name?: string;
}

/** One upload: an image (jpeg/png/webp/gif), an mp4 (or an `.m4v`, the same container — stored and served as mp4), or — through `uploads.audio` — an MP3 that becomes the audio
 *  reference of a clip (5 min max, tier-gated). `contentType` is read from `filename`/`path` when omitted. */
export interface UploadInput {
  /** Official bot integrations only — see {@link TelegramAuthor}. */
  telegramUser?: TelegramAuthor;
  path?: string;
  data?: Uint8Array | ArrayBuffer | Blob;
  base64?: string;
  filename?: string;
  contentType?: string;
  /** Record this upload as a CROP of an existing creation you own (images
   *  only) — description/tags/moderation verdict are inherited. Mutually
   *  exclusive with `erasedFromCreationId`. */
  croppedFromCreationId?: string;
  /** Record this upload as an ERASE edit of an existing creation you own
   *  (images only). Mutually exclusive with `croppedFromCreationId`. */
  erasedFromCreationId?: string;
  /** Land the upload directly inside this folder instead of the drive root. */
  targetFolderId?: string;
  /** Caption mode: the upload's generated caption focuses on the scene,
   *  outfit and pose instead of describing the pictured subject. Useful
   *  when the upload provides context for a character-ref generation. */
  sceneDescription?: boolean;
  signal?: AbortSignal;
}

/** `uploads.checkDuplicate` — advisory pre-flight (the upload itself still
 *  re-checks; a concurrent upload can race this answer). */
export interface DuplicateCheck {
  duplicate: boolean;
  existingCreationId: string | null;
  folderId: string | null;
}

/** Raw bytes of a CDN asset plus its content-type. */
export interface CdnAsset {
  bytes: Uint8Array;
  contentType: string;
  ext: string;
}

/** Anything that carries a CDN id — a raw id, or a Creation / QueueState / result. */
export type CdnRef =
  | string
  | { cdnId?: string; outputCdnId?: string; downloadUrl?: string };

/** Freshness of the server-side stats cache backing a response. */
export interface StatsCacheInfo {
  computedAt: string | null;
  ageSeconds: number | null;
  /** True when the blob was stale — a background refresh has been kicked;
   *  re-fetch in a bit for fresher numbers. */
  stale: boolean;
}

/** `stats.overview` — storage, counters, streak, smart-collection counts and
 *  per-tool recents for the key's account. */
export interface StatsOverview {
  storage: {
    usedBytes: number;
    quotaBytes: number;
    imageBytes: number;
    videoBytes: number;
    uploadBytes: number;
    /** TIXI conversations, counted in `usedBytes` (servers that do not send it: absent). */
    conversationBytes?: number;
    trashBytes: number;
  };
  counters: {
    totalCreations: number;
    weekCreations: number;
    weekDelta: number;
    privateFolders: number;
    sharedFolders: number;
    favoriteFolders: number;
    trashCreations: number;
  };
  streak: { days: number };
  smartSummaries: Array<{ id: string; count: number }>;
  toolsRecent: Record<string, { total: number; recentIds: string[] }>;
  cache: StatsCacheInfo;
}

/** `stats.generations` — net generation volume + spend over a window. */
export interface StatsGenerations {
  days: number;
  totals: { count: number; costUsd: number };
  byDay: Array<{ day: string; count: number; costUsd: number }>;
  byTool: Array<{ toolKind: string; count: number; costUsd: number }>;
  bySource: {
    machine: { count: number; costUsd: number };
    studio: { count: number; costUsd: number };
  };
}

/** One most-used reference with the config the studio would suggest for it. On older rows `requestedDuration` may hold
 *  retired values (6.5 / 7.5 s): pick the length from `me().videoDurations`. `frameInterpolation` is true when the clips were
 *  made in High FPS (set by the preset, never sent on a submit). */
export interface TopRef {
  referenceCreationId: string;
  useCount: number;
  suggestedTool?: string;
  latestUsedAt: string | null;
  suggestedConfig: {
    quality: string | null;
    style: string | null;
    motionStyle: string | null;
    requestedDuration: number | null;
    isEnhanced: boolean;
    frameInterpolation: boolean;
  };
}

/** `stats.top` — most-used refs, styles and keywords. */
export interface StatsTop {
  topRefs: TopRef[];
  topStyles: Array<{ style: string; count: number }>;
  topKeywords: Array<{ tag: string; count: number }>;
  cache: StatsCacheInfo;
}

/** `finance.wallet` — balance snapshot for the key's account. */
export interface FinanceWallet {
  /** $2DAI token balance (on-chain ledger, withdrawable). */
  tokens: number;
  /** USD credit (off-chain ledger, spend-only — what generations burn). */
  creditUsd: number;
  /** Effective tier id (`tier0`..`tier5`). */
  tier: string;
  pendingWithdrawal: boolean;
  pendingSwap: boolean;
  lockActive: boolean;
}

/** `finance.tier` — the 4 legs the effective tier is the max of. */
export interface AccountTier {
  effective: string;
  legs: {
    db: string | null;
    watermark: string | null;
    holdWatermark: string | null;
    dynamic: string | null;
  };
}

/** `finance.lock` — staking-lock lifecycle. `expiring-soon` = under 24h left
 *  (or ended, pending the expiry sweep). */
export type WalletLockStatus =
  | { kind: 'none' }
  | { kind: 'active' | 'expiring-soon'; lock: Record<string, unknown>; remainingMs: number };

/** One row of `finance.transactions` (deposits / withdrawals / swaps). */
export interface WalletTransaction {
  id: string;
  type: string;
  /** Unified status pill: credited / sent / refunded / rejected / pending /
   *  confirming / canceled / swapped. */
  status: string;
  asset: '2DAI' | 'USD';
  /** Magnitude — prepend the sign from `type` yourself. */
  amount: number;
  hash: string | null;
  date: string;
  processedDate: string | null;
  counterparty: string | null;
  reason: string | null;
  needsAdminReview: boolean;
  /** Swap rows only: the USD credited alongside the debited tokens. */
  secondaryUsd: number | null;
}

export interface TransactionPage {
  transactions: WalletTransaction[];
  /** 0-based page echoed by the server. */
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/** One point of a balance/credit history chart. */
export interface BalancePoint {
  date: string;
  /** Running balance AFTER this event. */
  balance: number;
  delta: number;
  /** The transaction type that produced the point. */
  type: string;
}

/** `finance.balanceHistory` — $2DAI balance over time. */
export interface BalanceHistory {
  currentBalance: number;
  airdropUsdCredit: number;
  points: BalancePoint[];
}

/** `finance.creditHistory` — USD credit over time. */
export interface CreditHistory {
  currentCredit: number;
  tokenBalance: number;
  points: BalancePoint[];
}

/** `finance.creditSources` — where credit came from / went over a window. */
export interface CreditSources {
  days: number;
  accruedUsd: number;
  bonusesUsd: number;
  swappedUsd: number;
  spentUsd: number;
}

/** `finance.tokenPrice` — the cached $2DAI quote (machines never trigger a
 *  live refresh; `staleMs` says how old the cache is). */
export interface TokenPrice {
  usdPrice: number;
  asOf: string | null;
  staleMs: number | null;
}

/** One entry of the public tier catalogue (`finance.tiers`). */
export interface TierInfo {
  /** Stable tier id (`tier0`..`tier5`). */
  key: string;
  name: string;
  /** USD lock-value floor to qualify. 0 for the free tier. */
  valueUSD: number;
  icon?: string;
  color?: string;
  gradientFrom?: string;
  gradientTo?: string;
  /** Per-tier defaults (queue caps, storage quota, feature gates, …). */
  settings?: Record<string, unknown>;
}

export interface ClientOptions {
  /** `2dai_sk_<keyId>_<secret>` from the dashboard → Integrations → API keys. */
  apiKey: string;
  /** API origin. Default `https://api.2dai.io`; the old `https://dapp.2dai.io:444` keeps working. */
  baseUrl?: string;
  /** Injectable fetch (tests / custom agents). Defaults to the global. */
  fetch?: typeof fetch;
  /** Per-request network timeout in ms (default 60000; an upload gets at least 180000). */
  timeoutMs?: number;
  /** Retries of a read (every GET, and a Studio quote) on 429 / 5xx / network errors, with backoff and
   *  `Retry-After` (default 2). A write — a generation submit above all — is never sent twice. */
  maxRetries?: number;
  /** Which official 2DAI integration this client runs inside (default `'sdk'`).
   *
   *  This is a closed set, not a free-form User-Agent: the server derives each
   *  creation's `source` from the client token, and `source` drives the
   *  dashboard's SDK / MCP collections and the origin pills. An open string
   *  invited both typos and spoofing of a label the platform treats as data.
   *
   *  Set `'mcp'` only from the official MCP server and `'telegram'` only from
   *  the official Telegram bot. Everything else — your own app, a script, a
   *  backend job — leaves this alone and lands as `sdk`. */
  integration?: Integration;
  /** Version of that integration, appended to the User-Agent for diagnostics
   *  (e.g. the MCP server's own version). Must look like `1.2.3`, optionally
   *  with a prerelease/build suffix. A malformed value is replaced by `0.0.0`
   *  rather than omitted — the token must match `name/x.y.z` for the server to
   *  recognise the integration at all, so an honest placeholder beats silently
   *  losing the attribution. */
  integrationVersion?: string;
}

/** Official integrations that may identify themselves to the API. Extending
 *  this means teaching `machineSourceFromUserAgent` about the new token too —
 *  the two live and die together. */
export type Integration = 'sdk' | 'mcp' | 'telegram';

// ─── TIXI chats (scope `chats`) ────────────────────────────────────────────────
// Read and organise only: nothing here sends a message, creates or branches a chat, or changes its mode / NSFW
// setting. A read writes nothing (the chat stays « unseen » on the web).

/** Colour of a chat folder or a Studio folder. */
export type FolderColor = 'violet' | 'indigo' | 'blue' | 'sky' | 'teal' | 'green' | 'amber' | 'orange' | 'pink' | 'red';

/** The kind of a TIXI chat. */
export type ChatMode = 'free' | 'image' | 'video';

/** One TIXI chat (a row of `chats.list`). */
export interface Chat {
  chatId: string;
  title: string;
  /** `''` until TIXI has summarised the chat. */
  summary: string;
  mode: ChatMode;
  favorite: boolean;
  nsfw: boolean;
  /** The chat folder, `null` = no folder. */
  chatFolderId: string | null;
  messageCount: number;
  /** Text weight, counted in the storage quota. */
  bytes: number;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string | null;
  trashed: boolean;
  trashedAt: string | null;
  /** Generations launched from this chat's cards, still in the queue. */
  generating: number;
  /** TIXI is writing a reply right now (trash and delete answer 409 `TURN_IN_PROGRESS`). */
  busy: boolean;
  branchedFrom: { chatId: string; messageIndex: number } | null;
  lastResult: { at: string; outcome: 'generated' | 'failed'; unseen: boolean } | null;
}

/** One reference of a chat; messages point at it by `index`. */
export interface ChatReference {
  index: number;
  creationId: string;
  kind: MediaKind;
  role: 'subject' | 'style' | 'idea' | 'unknown';
  /** Vision caption (`''` when none), cut at `maxChars`. */
  description: string;
  /** The creation is no longer available. */
  missing: boolean;
  /** Video references only. */
  frame?: 'first' | 'last';
  /** Audio references only. */
  durationMs?: number;
}

/** Settings of a prompt card. */
export interface ChatCardSettings {
  quality?: string;
  aspectRatio?: string;
  duration?: number;
  style?: string;
  dimension?: string;
  artisticStyleId?: string;
}

/** The working draft of a chat (its latest prompt card). */
export interface ChatDraft {
  messageIndex: number;
  tool: string | null;
  prompt: string;
  negativePrompt: string | null;
  settings: ChatCardSettings;
}

/** `chats.get` → `chat`: the row plus the reference table and the draft. */
export interface ChatDetail extends Chat {
  references: ChatReference[];
  draft: ChatDraft | null;
}

/** A live creation made from a card. `downloadUrl` is absolute here (the server sends `/cdn/file/<cdnId>`): GET it
 *  with the same Bearer key. */
export interface ChatResult {
  creationId: string;
  mediaKind: MediaKind;
  nsfwFlagged: boolean;
  width?: number;
  height?: number;
  variant?: string;
  generatedAt?: string;
  downloadUrl?: string;
}

/** The action of an assistant reply. */
export interface ChatCard {
  kind: 'draft' | 'generate' | 'search' | 'navigate' | 'show' | 'crop' | 'quote' | 'clarify';
  /** draft / generate: `'image-gen'`, `'character-ref'`, `'smart-edit'`, `'style-transfer'`, `'artist-painter'`,
   *  `'wallpaper-resize'`, `'video'` or `'video-next'`. */
  tool?: string;
  prompt?: string;
  negativePrompt?: string;
  settings?: ChatCardSettings;
  costUsd?: number;
  costIsEstimate?: boolean;
  variants?: Array<{ label: string; prompt: string }>;
  /** `ChatReference.index` values the prompt uses. */
  promptReferences?: number[];
  /** The tool needs a reference and none is usable. */
  missingReferences?: true;
  /** `running` (a generation is in the queue) › `generated` (a live result) › `failed` › `draft` (never launched). */
  status?: 'draft' | 'running' | 'generated' | 'failed';
  /** Generations still running (`queue.get` works on them). */
  queueIds?: string[];
  /** Live creations made from this card, oldest first (at most 24). */
  results?: ChatResult[];
  failure?: { status: string; variant?: string; at: string };
  searchQuery?: string;
  showReferences?: number[];
  crop?: { referenceIndex: number; subject: string; found: boolean };
}

/** One message of a chat. */
export interface ChatMessage {
  /** Dense per chat; may skip deleted rows. */
  index: number;
  role: 'user' | 'assistant';
  createdAt: string;
  /** role `user`: what the user wrote. */
  text?: string;
  /** role `assistant`: TIXI's reply (`''` when blocked); may hold `<Ref N>` markers. */
  reply?: string;
  /** A text field was cut at `maxChars`. */
  truncated?: true;
  /** The user edited and resent this message. */
  edited?: true;
  /** role `user`: references attached to the message (`ChatReference.index`). */
  references?: number[];
  /** role `assistant`: the action of the reply (absent for a plain reply). */
  card?: ChatCard;
  /** Automatic note: a card's generation finished or failed. */
  system?: {
    kind: 'generated' | 'failed';
    fromIndex: number;
    tool?: string;
    creationId?: string;
    status?: string;
    variant?: string;
    gone?: 'trashed' | 'deleted';
  };
  /** Moderation refused the reply. */
  blocked?: { by: 'input' | 'output'; reason: string | null };
}

/** Order of `chats.list`. Default `last-message` (`trashed-at` with `trashed: true`). */
export type ChatSort = 'last-message' | 'updated' | 'created' | 'az' | 'trashed-at';

export interface ChatListOptions {
  /** Matched in the title or the summary, case-insensitive (first 64 characters). Message texts are not searched. */
  search?: string;
  /** A chat folder id, or `'none'` for the chats in no folder. */
  chatFolderId?: string;
  /** `true` = favourites only, `false` = the others. */
  favorite?: boolean;
  mode?: ChatMode;
  /** Drop the NSFW chats (they are listed by default, with `nsfw: true`). */
  excludeNsfw?: boolean;
  /** The conversations trash instead of the active chats. */
  trashed?: boolean;
  sort?: ChatSort;
  /** 1..100, default 20. */
  limit?: number;
  /** ≥ 1, default 1. */
  page?: number;
  signal?: AbortSignal;
}

export interface ChatPage {
  chats: Chat[];
  /** The filtered set. */
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  /** The whole account; `max` = the chat limit (0 = unlimited). */
  counts: { active: number; trashed: number; max: number };
}

export interface ChatReadOptions {
  /** The page of messages just older than this index. */
  before?: number;
  /** The page of messages from this index on (reading forward). Not with `before`. */
  from?: number;
  /** 1..100, default 30. */
  limit?: number;
  /** `0` or absent (default) = full texts; any other value is clamped to 100..20000. Cuts texts, card prompts and
   *  reference captions. */
  maxChars?: number;
  signal?: AbortSignal;
}

/** `chats.get`: messages are oldest first within the page. */
export interface ChatThread {
  chat: ChatDetail;
  messages: ChatMessage[];
  /** Default / `before`: older messages exist. `from`: newer messages exist. */
  hasMore: boolean;
  /** Pass as `before` for the older page (`null` when reading forward). */
  nextBefore: number | null;
  /** Pass as `from` for the newer page (`null` when reading backward). */
  nextFrom: number | null;
}

export interface ChatPatch {
  /** Cut at 80 characters; becomes the user's title. */
  title?: string;
  favorite?: boolean;
}

export interface ChatPurgeOptions {
  /** 1..200 valid chat ids of the trash (else 400 `INVALID_CHAT_IDS`). */
  chatIds?: string[];
  /** Only chats trashed more than N days ago: an integer 1..3650 (else 400 `INVALID_OLDER_THAN_DAYS`). With `chatIds`:
   *  those chats, if trashed long enough. */
  olderThanDays?: number;
  signal?: AbortSignal;
}

// ─── Chat / Studio folders ─────────────────────────────────────────────────────

export interface ChatFolder {
  chatFolderId: string;
  title: string;
  color: FolderColor;
  sortIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowFolder {
  workflowFolderId: string;
  title: string;
  color: FolderColor;
  sortIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface ItemFolderInput {
  /** 1..40 characters. */
  title: string;
  /** Default: the next colour in turn. */
  color?: FolderColor;
}

export interface ItemFolderPatch {
  title?: string;
  color?: FolderColor;
  /** 0..100000. */
  sortIndex?: number;
}

export interface ItemFolderDeleteOptions {
  /** `keep` (default): the items go back to « no folder ». `trash`: every live item goes to its trash first (a
   *  workflow's run is stopped and its task paused; a chat where TIXI is replying is skipped). */
  items?: 'keep' | 'trash';
  signal?: AbortSignal;
}

export interface ChatFolderDeleteResult {
  chatFolderId: string;
  deleted: true;
  /** Items that left the folder (the trashed ones included). */
  cleared: number;
  trashed: number;
  skipped: number;
  trashedChatIds: string[];
}

export interface WorkflowFolderDeleteResult {
  workflowFolderId: string;
  deleted: true;
  cleared: number;
  trashed: number;
  skipped: number;
  trashedWorkflowIds: string[];
}

// ─── Studio (scope `studio`) ───────────────────────────────────────────────────
// Look, organise, run and schedule existing workflows. Nothing here creates, duplicates or edits a workflow graph,
// and the raw graph is never sent: `workflows.get` returns a readable summary.

/** Studio open or not: `null` = open. */
export interface StudioGate {
  open: false;
  reason: 'paused' | 'tier';
  message: string;
  requiredTier: string | null;
  requiredTierName: string | null;
}

/** `me().studio`. Counts are `null` when the server could not read them. */
export interface StudioAccount {
  available: boolean;
  gate: StudioGate | null;
  workflows: number | null;
  trashedWorkflows: number | null;
  maxWorkflows: number;
  maxToolsPerWorkflow: number;
  canUseTasks: boolean;
  tasks: number | null;
  activeTasks: number | null;
  maxTasks: number;
  liveRuns: number | null;
}

export type StudioRunStatus = 'running' | 'stopping' | 'completed' | 'partial' | 'failed' | 'cancelled';

/** A workflow (a row of `studio.workflows.list`). */
export interface StudioWorkflow {
  workflowId: string;
  title: string;
  favorite: boolean;
  /** Locked = the graph cannot be edited in the editor; runs and tasks still work. */
  locked: boolean;
  /** The Studio folder, `null` = no folder. */
  workflowFolderId: string | null;
  nodeCount: number;
  revision: number;
  createdAt: string;
  updatedAt: string;
  /** Last real edit (graph or rename). */
  editedAt: string;
  lastRunAt: string | null;
  lastRunId: string | null;
  lastRunStatus: StudioRunStatus | null;
  runCount: number;
  /** A run of this workflow is active now. */
  live: boolean;
  trashed: boolean;
  trashedAt: string | null;
  /** Last output shown on the card (Block NSFW applied). */
  cover: { creationId: string; kind: MediaKind } | null;
  task: { taskId: string; title: string; enabled: boolean; nextRunAt: string | null; pausedReason: string | null } | null;
  viewUrl: string;
}

/** A readable summary of one box of the graph. */
export interface StudioBox {
  boxId: string;
  /** Block type id, e.g. `'tool.image-gen'`. */
  block: string;
  title: string;
  /** « #2 » when another box shows the same title, else `null`. */
  boxIndex: number | null;
  category: 'inputs' | 'tools' | 'ai' | 'conditions' | 'settings' | 'helpers' | 'outputs';
  /** Counts toward « tools per workflow ». */
  tool: boolean;
  /** Boxes wired into this one. */
  from: string[];
  /** The box's own prompt / text setting, cut at 300 characters. */
  prompt: string | null;
  /** Save to collection / Collection box: its Cloud collection. */
  folderId: string | null;
}

export type StudioSettingType =
  | 'text' | 'textarea' | 'number' | 'boolean' | 'choice' | 'creation' | 'folder' | 'randomSource' | 'artisticStyle' | 'seconds';

/** One setting of an input box: what `inputs` may change for a run, a quote or a task. */
export interface StudioInputSetting {
  key: string;
  label: string;
  /** `creation` = a creationId of your drive; `folder` = a Cloud collection id; `randomSource` = `{ kind, id, label,
   *  count?, allowNSFW? }`. */
  type: StudioSettingType;
  value: unknown;
  required: boolean;
  /** Choice options. A value keeps its own type: durations are numbers, most others text. */
  options: Array<{ value: string | number; label: string; locked: boolean }> | null;
  min: number | null;
  max: number | null;
  maxLength: number | null;
}

/** An `input.*` or `setting.*` box. */
export interface StudioInputBox {
  boxId: string;
  block: string;
  title: string;
  boxIndex: number | null;
  /** Wired to something (an unlinked input does nothing in a run). */
  linked: boolean;
  settings: StudioInputSetting[];
}

/** A problem that blocks or warns, e.g. `FOLDER_GONE` (a Save to collection box files into a deleted collection). */
export interface StudioIssue {
  code: string;
  message: string;
  boxId: string | null;
  setting: string | null;
}

/** `studio.workflows.get`: the summary, never the raw graph. */
export interface StudioWorkflowDetail {
  workflow: StudioWorkflow;
  boxes: StudioBox[];
  inputs: StudioInputBox[];
  issues: StudioIssue[];
  task: StudioTask | null;
  activeRunId: string | null;
  /** The 5 latest runs, newest first. */
  recentRuns: StudioRunSummary[];
}

export type StudioWorkflowSort = 'az' | 'edited' | 'last-run';

export interface StudioWorkflowListOptions {
  /** A Studio folder id, or `'none'` for the workflows in no folder. */
  workflowFolderId?: string;
  favorite?: boolean;
  /** Title search (64 characters max). Sent as `q`. */
  search?: string;
  /** Default `az`. */
  sort?: StudioWorkflowSort;
  /** The trash instead (newest trashed first). */
  trashed?: boolean;
  /** 1..100, default 25. */
  limit?: number;
  /** ≥ 1, default 1. */
  page?: number;
  signal?: AbortSignal;
}

export interface StudioWorkflowPage {
  workflows: StudioWorkflow[];
  total: number;
  page: number;
  limit: number;
  /** Computed by the SDK: `page * limit < total`. */
  hasMore: boolean;
  counts: { active: number; trashed: number };
  limits: { maxWorkflows: number; maxToolsPerWorkflow: number; canUseTasks: boolean; maxTasks: number };
}

export interface StudioWorkflowPatch {
  /** 1..80 characters. */
  title?: string;
  favorite?: boolean;
  locked?: boolean;
}

export type StudioWorkflowBatchAction = 'trash' | 'restore' | 'delete';

export interface StudioWorkflowBatchResult {
  done: string[];
  failed: Array<{ workflowId: string; error: string }>;
}

/** Values for input boxes, for one run / quote only (never saved in the workflow): `{ [boxId]: { [settingKey]: value } }`.
 *  Only `input.*` / `setting.*` boxes (`StudioWorkflowDetail.inputs`). A Collection box takes `{ folderId: '<collection>' }`. */
export type StudioInputs = Record<string, Record<string, unknown>>;

export interface StudioQuoteParams {
  inputs?: StudioInputs;
  /** `'all'` = run every box again (no reuse); a list of boxIds = regenerate those boxes. */
  force?: 'all' | string[];
  signal?: AbortSignal;
}

export interface StudioRunParams extends StudioQuoteParams {
  /** The revision you looked at (an integer ≥ 1); older than the saved one → 409 `STALE_REVISION`. Default: the
   *  current one. */
  revision?: number;
  /** A spending limit in USD. At start: 409 `COST_ABOVE_MAX`, nothing charged, when the quote ceiling is above it.
   *  During the run: a paid step that would bring the run's charges past it is not submitted — that step fails
   *  `COST_ABOVE_MAX` (nothing charged for it) and the run stops, resumable. */
  maxCostUsd?: number;
}

export interface StudioQuoteStep {
  boxId: string;
  block: string;
  title: string;
  boxIndex: number | null;
  costUsd: number;
  reused: boolean;
  fullCostUsd: number | null;
  conditional: boolean;
}

/** `studio.runs.quote`: free, writes nothing. */
export interface StudioQuote {
  /** `false` = the run would be refused (see `errors`). */
  ok: boolean;
  /** Ceiling (dearest branch, `auto` quality at its top): the credit gate and `maxCostUsd` compare to it. */
  totalUsd: number;
  minUsd: number;
  /** `totalUsd` is a ceiling; the real charge may be lower. */
  upTo: boolean;
  /** Every step run again (`force: 'all'`). */
  fullUsd: number;
  fullUpTo: boolean;
  /** Steps reused at $0. */
  reusedCount: number;
  /** Every paid step would be reused. */
  nothingChanged: boolean;
  creditUsd: number;
  enoughCredit: boolean;
  /** `null` = the key has no cap. */
  keySpendLimitUsd: number | null;
  keySpentUsd: number;
  keyHeadroomUsd: number | null;
  tools: number;
  maxTools: number;
  media: number;
  mediaLeftToday: number | null;
  tixi: number;
  /** `null` = unlimited. */
  tixiLeftToday: number | null;
  steps: StudioQuoteStep[];
  errors: StudioIssue[];
  /** `LOW_CREDIT`, `RANDOM_SOURCE_EMPTY`, … */
  warnings: StudioIssue[];
}

export type StudioRunStepStatus =
  | 'waiting' | 'ready' | 'submitting' | 'queued' | 'processing' | 'done' | 'failed' | 'blocked' | 'skipped' | 'cancelled' | 'bypassed';

export interface StudioRunStep {
  boxId: string;
  block: string;
  title: string;
  boxIndex: number | null;
  status: StudioRunStepStatus;
  /** `null` when nothing was charged. */
  costUsd: number | null;
  refunded: boolean;
  /** Result reused at $0. */
  reused: boolean;
  /** The generation row (`queue.get` works on it). */
  queueId: string | null;
  error: { code: string; message: string } | null;
  note: string | null;
  /** Media this step made (your live files; Block NSFW applied). */
  creationIds: string[];
  /** Text this step made, cut at 2 000 characters. */
  text: string | null;
  textTruncated: boolean;
}

/** A run in a list. */
export interface StudioRunSummary {
  runId: string;
  workflowId: string;
  workflowTitle: string;
  status: StudioRunStatus;
  active: boolean;
  /** Counted steps done / in all; steps not taken (branches). */
  done: number;
  total: number;
  notTaken: number;
  costEstimateUsd: number;
  costChargedUsd: number;
  costRefundedUsd: number;
  /** Charged − refunded. */
  netCostUsd: number;
  createdAt: string;
  updatedAt: string;
  endedAt: string | null;
  cancelRequested: boolean;
  resumable: boolean;
  startedBy: 'manual' | 'api' | 'task' | 'new-file';
  /** The key its paid steps are charged to: the starting key, or the key of the last resume by API (a task run
   *  resumed by a key stays a task run). `null` = charged to the account (web). */
  apiKeyId: string | null;
  /** Only when `startedBy` is `api`: the starting key's label, as it was then (a later rename, revoke or resume does
   *  not change it). */
  apiKeyLabel: string | null;
  reusedCount: number;
  waitingForSlot: { since: string; used: number; max: number } | null;
  /** A Stop box ended it (a success). */
  stoppedBy: { boxId: string; title: string; reason: string | null } | null;
  error: { code: string; message: string; boxId: string | null } | null;
  viewUrl: string;
}

/** One run, with its steps and outputs. */
export interface StudioRun extends StudioRunSummary {
  steps: StudioRunStep[];
  /** Every creation the run made, in run order. */
  outputs: Array<{ creationId: string; kind: MediaKind; boxId: string }>;
}

export interface StudioRunListOptions {
  workflowId?: string;
  /** Live runs only. */
  active?: boolean;
  /** 1..50, default 20. */
  limit?: number;
  /** ISO date: runs older than it. */
  before?: string;
  signal?: AbortSignal;
}

export interface StudioRunPage {
  runs: StudioRunSummary[];
  gate: StudioGate | null;
}

export interface StudioRunRead {
  run: StudioRun;
  gate: StudioGate | null;
}

export type StudioTaskTrigger =
  | { kind: 'interval'; everyMinutes: number }
  | { kind: 'daily'; time: string; timeZone: string }
  /** `folderId` = the watched Cloud collection. */
  | { kind: 'folder-new-file'; folderId: string };

export type StudioTaskPausedReason =
  | 'failures' | 'credit' | 'moderation' | 'spend-cap' | 'account' | 'workflow-gone' | 'tier' | 'input-gone' | 'error'
  | 'limits' | 'trashed';

/** The task of a workflow (one per workflow). It fires on the scheduler, in the account's name, bounded by its own
 *  daily cap, never by a key's limit. */
export interface StudioTask {
  taskId: string;
  workflowId: string;
  workflowTitle: string;
  /** The workflow is in the trash: the task is suspended. */
  workflowTrashed: boolean;
  title: string;
  enabled: boolean;
  trigger: StudioTaskTrigger;
  /** `folder-new-file`: the image / video input box the new file goes into. */
  inputBoxId: string | null;
  inputBox: { title: string; boxIndex: number | null } | null;
  inputs: StudioInputs | null;
  dailySpendCapUsd: number;
  /** Today, UTC. */
  spentTodayUsd: number;
  nextRunAt: string | null;
  /** A run of the workflow is live: the task waits for its end. */
  waitingOnRunId: string | null;
  failureCount: number;
  pausedReason: StudioTaskPausedReason | null;
  /** e.g. `FOLDER_GONE`, `QUEUE_BLOCKED`, `TOO_MANY_STEPS`. */
  pausedCode: string | null;
  pausedMessage: string | null;
  pausedBoxId: string | null;
  pausedAt: string | null;
  /** `reason: 'account'` = the account's Terms are behind: the task skips its slots until they are accepted again. */
  lastSkip: { at: string; reason: string; message: string | null } | null;
  lastRun: { runId: string; status: string; createdAt: string; endedAt: string | null; netCostUsd: number } | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudioTaskLimits {
  canUseTasks: boolean;
  maxTasks: number;
  tasks: number;
  activeTasks: number;
  minIntervalMinutes: number;
  maxIntervalMinutes: number;
  intervalStepMinutes: number;
  defaultDailySpendCapUsd: number;
  minDailySpendCapUsd: number;
  maxDailySpendCapUsd: number;
  maxFailures: number;
}

export interface StudioTaskPage {
  tasks: StudioTask[];
  limits: StudioTaskLimits;
}

/** Never with a graph key (`graph`, `revision`, `nodes`, …): 400 `GRAPH_EDIT_NOT_ALLOWED`. */
export interface StudioTaskCreateParams {
  workflowId: string;
  trigger: StudioTaskTrigger;
  /** Default from the trigger (« Every hour », …). */
  title?: string;
  /** Default `true` (on), like the web. Must be a real boolean, else 400 `INVALID_SCHEDULE`. */
  enabled?: boolean;
  /** `folder-new-file`: the image / video input box the new file goes into. */
  inputBoxId?: string;
  inputs?: StudioInputs;
  /** Default `limits.defaultDailySpendCapUsd`. */
  dailySpendCapUsd?: number;
}

/** `title` and `enabled: false` need `manage`; `enabled: true`, `trigger`, `inputBoxId`, `inputs` and
 *  `dailySpendCapUsd` need `generate`. `null` clears `inputBoxId` / `inputs`. */
export interface StudioTaskPatch {
  title?: string;
  enabled?: boolean;
  trigger?: StudioTaskTrigger;
  inputBoxId?: string | null;
  inputs?: StudioInputs | null;
  dailySpendCapUsd?: number;
}
