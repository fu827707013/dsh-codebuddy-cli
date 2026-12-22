import { TraeStreamFailure } from './upstream.ts'

/**
 * TRAE SOLO's chat endpoint does NOT speak OpenAI SSE. It emits its own event
 * frames on HTTP 200:
 *
 *   event: metadata      data: {"session_id":"...","model":"...",...}
 *   event: output        data: {"response":"","reasoning_content":"The","tool_calls":null,...}
 *   event: extra_info    data: {...}
 *   event: token_usage   data: {"prompt_tokens":296,"completion_tokens":53,...}
 *   event: done          data: {"finish_reason":"stop"}
 *   event: error         data: {"code":4001,"message":"..."}
 *
 * The OpenAI-compatible readers below the shim (pi-ai's `openai-completions`
 * API, bili's proxy) need `choices[0].delta` chunks terminated by a
 * `finish_reason` and a `[DONE]` sentinel. Piping TRAE's frames through
 * unchanged produces a 200 stream with no terminal event, which reads as a
 * truncated turn ("upstream stream ended before a completion event").
 */
export interface TraeToOpenAiOptions {
  /** Chat-completion id stamped on every emitted chunk. */
  id: string
  /** Model id the client asked for; echoed in every chunk. */
  model: string
  /** Unix seconds stamped on every chunk. Filled per chunk when omitted. */
  now?: () => number
  /**
   * Called once when the upstream accepts the request (the first non-error
   * frame arrives). A call refused with `event:error` does not consume quota,
   * so it never triggers this.
   */
  onCall?: () => void
  /**
   * Called with the quota facts inside an `event:error` frame's `extra`
   * (notably code 4031: quota/used/dimension/next_flash).
   */
  onQuota?: (snapshot: TraeQuotaSnapshot) => void
}

/** Quota facts TRAE reports in `event:error`'s `extra` field (code 4031). */
export interface TraeQuotaSnapshot {
  quota?: number
  used?: number
  dimension?: string
  resetsAtMs?: number
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/**
 * Parse `event:error`'s `extra` (a JSON string or object) into quota facts.
 * Returns undefined when `extra` is absent or carries none of them.
 */
export function parseTraeQuotaExtra(extra: unknown): TraeQuotaSnapshot | undefined {
  if (extra === null || extra === undefined) return undefined
  let value: unknown = extra
  if (typeof extra === 'string') {
    const text = extra.trim()
    if (text.length === 0) return undefined
    try { value = JSON.parse(text) } catch { return undefined }
  }
  if (value === null || typeof value !== 'object') return undefined
  const o = value as Record<string, unknown>
  const snapshot: TraeQuotaSnapshot = {}
  const quota = finiteNumber(o['quota'])
  const used = finiteNumber(o['used'])
  const dimension = nonEmptyString(o['dimension'])
  const next = finiteNumber(o['next_flash'])
  if (quota !== undefined) snapshot.quota = quota
  if (used !== undefined) snapshot.used = used
  if (dimension !== undefined) snapshot.dimension = dimension
  if (next !== undefined) snapshot.resetsAtMs = next
  return Object.keys(snapshot).length > 0 ? snapshot : undefined
}

/**
 * TRAE reports some refusals (notably code 4031) with an empty `message` and
 * the real facts inside `extra` (a JSON string carrying quota/used/dimension/
 * next_flash). Without this, the error surfaces as a bare
 * "TRAE upstream error: TRAE upstream error".
 */
function describeTraeError(extra: unknown): string | undefined {
  if (extra === null || extra === undefined) return undefined
  const snapshot = parseTraeQuotaExtra(extra)
  if (snapshot !== undefined && (snapshot.quota !== undefined || snapshot.used !== undefined)) {
    const parts: string[] = []
    parts.push(`${snapshot.dimension ?? 'quota'} quota exhausted (used ${snapshot.used ?? '?'}/${snapshot.quota ?? '?'})`)
    if (snapshot.resetsAtMs !== undefined) parts.push(`resets at ${new Date(snapshot.resetsAtMs).toISOString()}`)
    return parts.join(', ')
  }
  if (typeof extra === 'string') {
    const text = extra.trim()
    return text.length > 0 ? text.slice(0, 240) : undefined
  }
  try {
    const text = JSON.stringify(extra)
    return text !== undefined ? text.slice(0, 240) : undefined
  } catch {
    return undefined
  }
}

/**
 * Map TRAE's token_usage frame onto the OpenAI usage shape. Returns undefined
 * when the frame carries no token counts.
 */
export function traeUsageToOpenAi(raw: unknown): Record<string, unknown> | undefined {
  if (raw === null || typeof raw !== 'object') return undefined
  const usage = raw as Record<string, unknown>
  const prompt = finiteNumber(usage['prompt_tokens']) ?? finiteNumber(usage['input_tokens'])
  const completion = finiteNumber(usage['completion_tokens']) ?? finiteNumber(usage['output_tokens'])
  if (prompt === undefined && completion === undefined) return undefined
  const total = finiteNumber(usage['total_tokens']) ?? ((prompt ?? 0) + (completion ?? 0))
  const cached = finiteNumber(usage['cache_read_input_tokens']) ?? finiteNumber(usage['cached_tokens'])
  const reasoning = finiteNumber(usage['reasoning_tokens'])
  const out: Record<string, unknown> = {}
  if (prompt !== undefined) out['prompt_tokens'] = prompt
  if (completion !== undefined) out['completion_tokens'] = completion
  out['total_tokens'] = total
  if (cached !== undefined) out['prompt_tokens_details'] = { cached_tokens: cached }
  if (reasoning !== undefined) out['completion_tokens_details'] = { reasoning_tokens: reasoning }
  return out
}

export class TraeToOpenAiTranslator {
  private readonly id: string
  private readonly model: string
  private readonly now: () => number
  private readonly onCall: (() => void) | undefined
  private readonly onQuota: ((snapshot: TraeQuotaSnapshot) => void) | undefined
  private readonly sentToolIds = new Set<number>()
  private buffer = ''
  private started = false
  private accepted = false
  private finished = false
  private errored: TraeStreamFailure | undefined
  private sawToolCall = false

  constructor(options: TraeToOpenAiOptions) {
    this.id = options.id
    this.model = options.model
    this.now = options.now ?? (() => Math.floor(Date.now() / 1000))
    this.onCall = options.onCall
    this.onQuota = options.onQuota
  }

  /** True once a terminal `done` frame has been emitted. */
  get isFinished(): boolean {
    return this.finished
  }

  /**
   * Feed raw text. Returns the complete payloads (without the `data: ` prefix
   * or trailing blank line) to forward to the client, in order.
   */
  push(text: string): string[] {
    this.buffer += text
    const out: string[] = []
    for (;;) {
      const match = /\r?\n\r?\n/.exec(this.buffer)
      if (match === null) break
      const frame = this.buffer.slice(0, match.index)
      this.buffer = this.buffer.slice(match.index + match[0].length)
      this.translateFrame(frame, out)
    }
    return out
  }

  /**
   * Signal end of input. If the upstream ended cleanly on a `done` frame,
   * returns the remaining payloads including `[DONE]`. If the stream ended
   * without a terminal event, throws a TraeStreamFailure so the shim can write
   * an in-stream error instead of a silent truncation.
   */
  finish(): string[] {
    const out: string[] = []
    if (this.buffer.trim().length > 0) this.translateFrame(this.buffer.trim(), out)
    this.buffer = ''
    if (this.errored !== undefined) throw this.errored
    if (!this.finished) {
      throw new TraeStreamFailure(
        'upstream stream ended before a completion event; this turn may be incomplete',
        'server',
        500,
        undefined,
      )
    }
    out.push('[DONE]')
    return out
  }

  private translateFrame(frame: string, out: string[]): void {
    let event = 'message'
    const dataLines: string[] = []
    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice('event:'.length).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice('data:'.length).trimStart())
    }
    if (dataLines.length === 0) return
    const dataText = dataLines.join('\n')
    if (dataText === '[DONE]') {
      this.finished = true
      return
    }
    let data: unknown
    try {
      data = JSON.parse(dataText)
    } catch {
      return
    }
    if (event !== 'error' && !this.accepted) {
      this.accepted = true
      this.onCall?.()
    }
    // Some gateways already emit OpenAI-shaped chunks; pass those through.
    if (data !== null && typeof data === 'object' && Array.isArray((data as Record<string, unknown>)['choices'])) {
      if (event !== 'output') {
        out.push(dataText)
        return
      }
    }
    switch (event) {
      case 'output':
        this.handleOutput(data, out)
        return
      case 'token_usage': {
        const usage = traeUsageToOpenAi(data)
        if (usage !== undefined) out.push(this.emit({}, undefined, usage))
        return
      }
      case 'done': {
        if (this.finished) return
        const record = (data ?? {}) as Record<string, unknown>
        const reason = nonEmptyString(record['finish_reason'])
        const finishReason = this.sawToolCall || reason === 'tool_calls' ? 'tool_calls' : (reason ?? 'stop')
        this.finished = true
        out.push(this.emit({}, finishReason, undefined))
        return
      }
      case 'error': {
        const record = (data ?? {}) as Record<string, unknown>
        const code = finiteNumber(record['code'])
        const snapshot = parseTraeQuotaExtra(record['extra'])
        if (snapshot !== undefined) this.onQuota?.(snapshot)
        const message = nonEmptyString(record['message']) ?? describeTraeError(record['extra'])
        const detail = [message, code !== undefined ? `code ${code}` : undefined]
          .filter((part): part is string => part !== undefined && part.length > 0)
          .join(' ')
        this.errored = new TraeStreamFailure(
          `TRAE upstream error: ${detail.length > 0 ? detail : 'unknown upstream error'}`,
          'client',
          400,
          code,
        )
        throw this.errored
      }
      default:
        // metadata / extra_info / timing_cost / heartbeat: nothing the OpenAI
        // chunk format can carry; skip.
        return
    }
  }

  private handleOutput(data: unknown, out: string[]): void {
    const record = (data ?? {}) as Record<string, unknown>
    const delta: Record<string, unknown> = {}
    const reasoning = nonEmptyString(record['reasoning_content'])
    if (reasoning !== undefined) delta['reasoning_content'] = reasoning
    const content = nonEmptyString(record['response'])
    if (content !== undefined) delta['content'] = content
    const toolCalls = Array.isArray(record['tool_calls']) ? record['tool_calls'] : []
    if (toolCalls.length > 0) {
      const deltas: Record<string, unknown>[] = []
      for (const raw of toolCalls) {
        if (raw === null || typeof raw !== 'object') continue
        const tool = raw as Record<string, unknown>
        const index = finiteNumber(tool['index']) ?? 0
        const fn = tool['function_call'] !== null && typeof tool['function_call'] === 'object'
          ? tool['function_call'] as Record<string, unknown>
          : {}
        const id = nonEmptyString(tool['id'])
        const name = nonEmptyString(fn['name'])
        const args = nonEmptyString(fn['arguments'])
        if (id === undefined && name === undefined && args === undefined) continue
        const entry: Record<string, unknown> = { index, type: 'function', function: {} }
        const f = entry['function'] as Record<string, unknown>
        if (id !== undefined && !this.sentToolIds.has(index)) {
          entry['id'] = id
          this.sentToolIds.add(index)
        }
        if (name !== undefined) f['name'] = name
        f['arguments'] = args ?? ''
        deltas.push(entry)
        this.sawToolCall = true
      }
      if (deltas.length > 0) delta['tool_calls'] = deltas
    }
    if (Object.keys(delta).length === 0) return
    out.push(this.emit(delta, undefined, undefined))
  }

  private emit(
    delta: Record<string, unknown>,
    finishReason: string | undefined,
    usage: Record<string, unknown> | undefined,
  ): string {
    const withRole: Record<string, unknown> = this.started ? delta : { role: 'assistant', ...delta }
    this.started = true
    const chunk: Record<string, unknown> = {
      id: this.id,
      object: 'chat.completion.chunk',
      created: this.now(),
      model: this.model,
      choices: [{ index: 0, delta: withRole, finish_reason: finishReason ?? null }],
    }
    if (usage !== undefined) chunk['usage'] = usage
    return JSON.stringify(chunk)
  }
}

/** Wrap a Web ReadableStream body of TRAE frames into OpenAI SSE chunks. */
export function translateTraeStreamToOpenAi(
  body: ReadableStream<Uint8Array>,
  options: TraeToOpenAiOptions,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  const translator = new TraeToOpenAiTranslator(options)
  const reader = body.getReader()
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) {
          const payloads = translator.finish()
          for (const payload of payloads) controller.enqueue(encoder.encode(`data: ${payload}\n\n`))
          controller.close()
          return
        }
        const payloads = translator.push(decoder.decode(value, { stream: true }))
        if (payloads.length > 0) {
          for (const payload of payloads) controller.enqueue(encoder.encode(`data: ${payload}\n\n`))
          return
        }
      }
    },
    cancel(reason) {
      return reader.cancel(reason)
    },
  })
}
