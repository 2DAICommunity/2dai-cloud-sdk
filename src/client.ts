// The 2DAI client — the single entry point. Construct it with an API key from
// the dashboard (Integrations → API keys), then reach the API through the
// `generate`, `creations`, `folders`, `artisticStyles`, `uploads`, `queue`, `cdn`, `stats`,
// `finance`, `chats` and `studio` namespaces.
//
// About the stack — every call here hits 2DAI's own image and video models, running
// on 2DAI's own **private cloud** network. `me().modelChannels` / `me().modelLabels`
// name the engine behind each channel (`videoModel` / `imageModel`), and every rule of
// a channel follows that engine. Prompt rewriting (the "TIXI"
// pass that expands short prompts before generation) uses an in-house LLM, not
// re-sold third-party model access. All models originate from the open-source
// community or 2DAI's own R&D, disassembled and fine-tuned to align with the
// legacy and 2DAI❤️ART style lines.

import { Http } from './http';
import { createGenerate, type GenerateNamespace } from './generate';
import { createCreations, type CreationsNamespace } from './creations';
import { createFolders, type FoldersNamespace } from './folders';
import { createArtisticStyles, type ArtisticStylesNamespace } from './artistic-styles';
import { createUploads, type UploadsNamespace } from './uploads';
import { createQueue, type QueueNamespace } from './queue';
import { createCdn, type CdnNamespace, type DownloadOptions } from './cdn';
import { createStats, type StatsNamespace } from './stats';
import { createFinance, type FinanceNamespace } from './finance';
import { createChats, type ChatsNamespace } from './chats';
import { createStudio, type StudioNamespace } from './studio';
import type { Account, CdnRef, ClientOptions } from './types';

export class Client {
  /** Text-to-image, ref tools, wallpaper-resize, and video generation. */
  readonly generate: GenerateNamespace;
  /** List / fetch your creations + organise the drive (move/trash/publish/…). */
  readonly creations: CreationsNamespace;
  /** List + CRUD your folders (collections) and sidebar groups. */
  readonly folders: FoldersNamespace;
  /** The curated artistic styles available to `generate.artisticStyle` (read-only). */
  readonly artisticStyles: ArtisticStylesNamespace;
  /** Upload local media into your library. */
  readonly uploads: UploadsNamespace;
  /** Inspect / wait on / cancel generation queue items. */
  readonly queue: QueueNamespace;
  /** Download creation bytes (image or video) authenticated with your key. */
  readonly cdn: CdnNamespace;
  /** Read-only account analytics (overview / generations / top). */
  readonly stats: StatsNamespace;
  /** Read-only money data — needs the opt-in `finance` scope (except
   *  `tiers` / `tokenPrice`, which only need `read`). */
  readonly finance: FinanceNamespace;
  /** Read and organise your TIXI chats — needs the opt-in `chats` scope (with `read` / `manage`). Never writes a
   *  message. */
  readonly chats: ChatsNamespace;
  /** Look at, organise, run and schedule your Studio workflows — needs the opt-in `studio` scope (with `read` /
   *  `manage` / `generate`). Never edits a workflow graph. */
  readonly studio: StudioNamespace;

  private readonly http: Http;

  constructor(options: ClientOptions) {
    this.http = new Http(options);
    this.generate = createGenerate(this.http);
    this.creations = createCreations(this.http);
    this.folders = createFolders(this.http);
    this.artisticStyles = createArtisticStyles(this.http);
    this.uploads = createUploads(this.http);
    this.queue = createQueue(this.http);
    this.cdn = createCdn(this.http);
    this.stats = createStats(this.http);
    this.finance = createFinance(this.http);
    this.chats = createChats(this.http);
    this.studio = createStudio(this.http);
  }

  /** The API origin this client talks to. */
  get baseUrl(): string {
    return this.http.baseUrl;
  }

  /** `GET /v1/me` — your account, credit, tier, and the calling key's context: what each model channel takes
   *  (`channels`), the presets and lengths you may submit, your links. `studio` is only sent to a key with the
   *  `studio` scope and no key policy. Scope `read`; never refused for a policy key. */
  me(signal?: AbortSignal): Promise<Account> {
    return this.http.request<Account>('GET', '/v1/me', { signal });
  }

  /** Shortcut for `cdn.download` — image or video bytes, or a file on disk. */
  download(ref: CdnRef, opts?: DownloadOptions) {
    return this.cdn.download(ref, opts);
  }
}
