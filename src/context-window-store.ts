/**
 * Per-model local context caps for the CodeBuddy route.
 *
 * These values are *narrowings*, never widenings: CodeBuddy declares the context
 * length its route accepts, and the plugin may only advertise something smaller
 * to the harness. The harness derives its compaction thresholds from the length
 * it sees as `contextWindow`, so a cap changes the point at which the harness
 * compacts a conversation — it changes nothing about what the upstream accepts
 * (requests still traverse CodeBuddy at their full size).
 *
 * Lifetime and storage:
 *
 * - Loaded once at startup so the first picker read after a restart already
 *   carries the caps.
 * - `get()` is synchronous and answers from memory: the adapter's `buildModels`
 *   runs on every `getModels()` call (the picker and the compaction path both go
 *   through it), so the read must not wait on the filesystem.
 * - `set()` writes under the shared lock and only then swaps the in-memory map,
 *   so a failed write can never leave the process advertising a cap it did not
 *   persist.
 *
 * The file lives beside the account store under `$DSH_HOME` rather than in the
 * plugin's settings section: the schema there has no array-of-object field that
 * could carry per-model entries without exposing them to the generated form.
 *
 * @module dsh-codebuddy-cli/context-window-store
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'

/** Basename of the caps document inside the Harness home. */
export const CODEBUDDY_CONTEXT_WINDOWS_FILENAME = 'codebuddy-context-windows.json'

/** Current on-disk format version; readers reject others. */
const CONTEXT_WINDOWS_FORMAT_VERSION = 1

/** Stored caps, keyed by model id. */
type Caps = Record<string, number>

/** On-disk shape of the caps document. */
interface ContextWindowsDocument {
  version: typeof CONTEXT_WINDOWS_FORMAT_VERSION
  /** Local caps per model id, in tokens. */
  contextWindows: Caps
}

/** Path of the caps document. */
export function codebuddyContextWindowsPath(): string {
  return join(resolveDshHome(), CODEBUDDY_CONTEXT_WINDOWS_FILENAME)
}

/** Whether a filesystem error reports an absent path. */
function isENOENT(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'
}

/**
 * A value the file may carry: a positive safe integer, or nothing.
 *
 * Everything else is dropped rather than clamped. A truncated or hand-edited
 * document should lose the affected entry, not turn a typo into a cap the
 * operator never chose.
 */
function usableWindow(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

/** Parse and validate a caps document; returns undefined when the shape is wrong. */
function parseDocument(text: string): ContextWindowsDocument | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
  const document = parsed as Record<string, unknown>
  if (document['version'] !== CONTEXT_WINDOWS_FORMAT_VERSION) return undefined
  const source = document['contextWindows']
  if (typeof source !== 'object' || source === null || Array.isArray(source)) return undefined
  const contextWindows: Caps = {}
  for (const [model, value] of Object.entries(source as Record<string, unknown>)) {
    const window = usableWindow(value)
    if (window !== undefined) contextWindows[model] = window
  }
  return { version: CONTEXT_WINDOWS_FORMAT_VERSION, contextWindows }
}

/** Read the caps document from disk, treating absence or damage as "no caps". */
async function readCaps(path: string): Promise<ContextWindowsDocument> {
  try {
    const text = await readFile(path, 'utf8')
    return parseDocument(text) ?? { version: CONTEXT_WINDOWS_FORMAT_VERSION, contextWindows: {} }
  } catch (error: unknown) {
    if (!isENOENT(error)) throw error
    return { version: CONTEXT_WINDOWS_FORMAT_VERSION, contextWindows: {} }
  }
}

/**
 * The caps store.
 *
 * One instance per plugin apply; the path is injectable so tests can point at a
 * temporary directory instead of the real `$DSH_HOME`.
 */
export class CodeBuddyContextWindowStore {
  private readonly path: string
  private caps: Caps = {}

  constructor(path: string = codebuddyContextWindowsPath()) {
    this.path = path
  }

  /** Current caps, in memory. Synchronous by design; see the module comment. */
  get(): Readonly<Caps> {
    return { ...this.caps }
  }

  /**
   * Load the document once. A missing file is the normal first run and yields an
   * empty set; a damaged one is reported the same way (every entry is dropped),
   * because refusing to start over a display preference would trade a visible
   * feature for a crash.
   */
  async load(): Promise<void> {
    const document = await readCaps(this.path)
    this.caps = document.contextWindows
  }

  /**
   * Persist one model's cap, or drop it with `null`.
   *
   * The write re-reads the document under the lock and merges into it, so a
   * concurrent process (or an edit made while the process was running) keeps its
   * entries. The in-memory map is replaced only after the write lands.
   *
   * @param model - model id the cap applies to.
   * @param window - tokens, or `null` to advertise the upstream length again.
   * @returns the caps now in effect.
   */
  async set(model: string, window: number | null): Promise<Readonly<Caps>> {
    if (window !== null) {
      const usable = usableWindow(window)
      if (usable === undefined) throw new Error(`contextWindow must be a positive integer, got ${String(window)}`)
    }
    return withFileLock(this.path, async () => {
      const document = await readCaps(this.path)
      const contextWindows: Caps = { ...document.contextWindows }
      if (window === null) delete contextWindows[model]
      else contextWindows[model] = window
      // An empty document is still written: it records "caps were edited and
      // then all cleared" and keeps the file's presence stable across restarts.
      await writeFileAtomic(this.path, `${JSON.stringify({ ...document, contextWindows } satisfies ContextWindowsDocument, null, 2)}\n`, {
        mode: 0o600,
        dirMode: 0o700,
      })
      this.caps = contextWindows
      return { ...contextWindows }
    })
  }
}
