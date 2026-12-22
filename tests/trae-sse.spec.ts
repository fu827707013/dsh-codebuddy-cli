import { describe, expect, it } from 'vitest'
import { TraeToOpenAiTranslator, traeUsageToOpenAi } from '../vendor/trae/src/trae-sse.ts'

type Chunk = {
  id: string
  object: string
  created: number
  model: string
  choices: Array<{ index: number; delta: Record<string, unknown>; finish_reason: string | null }>
  usage?: Record<string, unknown>
}

function translator(): TraeToOpenAiTranslator {
  return new TraeToOpenAiTranslator({ id: 'chatcmpl-test', model: 'deepseek-v4.1-flash', now: () => 42 })
}

function parse(payload: string): Chunk {
  return JSON.parse(payload) as Chunk
}

const META = 'event:metadata\ndata:{"session_id":"s1","model":""}\n\n'
const OUTPUT_REASONING = 'event:output\ndata:{"response":"","reasoning_content":"Let me","tool_calls":null}\n\n'
const OUTPUT_TEXT = 'event:output\ndata:{"response":"OK","reasoning_content":null,"tool_calls":null}\n\n'
const USAGE = 'event:token_usage\ndata:{"prompt_tokens":35,"completion_tokens":11,"total_tokens":46,"cache_read_input_tokens":3,"reasoning_tokens":9}\n\n'
const DONE = 'event:done\ndata:{"finish_reason":"stop"}\n\n'

describe('TRAE SSE → OpenAI translation', () => {
  it('translates a TRAE stream into OpenAI chunks with reasoning, content, usage and terminal', () => {
    const t = translator()
    const all = [
      ...t.push(META),
      ...t.push(OUTPUT_REASONING),
      ...t.push(OUTPUT_TEXT),
      ...t.push(USAGE),
      ...t.push(DONE),
      ...t.finish(),
    ]
    expect(all.at(-1)).toBe('[DONE]')
    const chunks = all.slice(0, -1).map(parse)
    expect(chunks[0]).toMatchObject({
      id: 'chatcmpl-test', object: 'chat.completion.chunk', created: 42, model: 'deepseek-v4.1-flash',
      choices: [{ index: 0, delta: { role: 'assistant', reasoning_content: 'Let me' }, finish_reason: null }],
    })
    expect(chunks[1]?.choices[0]?.delta).toEqual({ content: 'OK' })
    expect(chunks[2]?.usage).toEqual({
      prompt_tokens: 35, completion_tokens: 11, total_tokens: 46,
      prompt_tokens_details: { cached_tokens: 3 }, completion_tokens_details: { reasoning_tokens: 9 },
    })
    expect(chunks[3]?.choices[0]?.finish_reason).toBe('stop')
  })

  it('handles frames split arbitrarily across chunks', () => {
    const t = translator()
    const raw = META + OUTPUT_REASONING + OUTPUT_TEXT + DONE
    const collected: string[] = []
    for (let i = 0; i < raw.length; i += 7) collected.push(...t.push(raw.slice(i, i + 7)))
    collected.push(...t.finish())
    expect(collected.at(-1)).toBe('[DONE]')
    const deltas = collected.slice(0, -1).map(parse)
    expect(deltas[0]?.choices[0]?.delta['reasoning_content']).toBe('Let me')
    expect(deltas[1]?.choices[0]?.delta['content']).toBe('OK')
    expect(deltas[2]?.choices[0]?.finish_reason).toBe('stop')
  })

  it('throws a TraeStreamFailure when EOF arrives without a done frame', () => {
    const t = translator()
    t.push(META)
    t.push(OUTPUT_TEXT)
    expect(() => t.finish()).toThrowError(/upstream stream ended before a completion event/)
  })

  it('translates a TRAE tool_calls sequence into incremental OpenAI tool deltas', () => {
    const t = translator()
    const frames = [
      'event:output\ndata:{"response":"","reasoning_content":"hmm","tool_calls":null}\n\n',
      'event:output\ndata:{"response":"","reasoning_content":null,"tool_calls":[{"index":0,"id":"call_1","type":"function","function_call":{"name":"echo","arguments":""}}]}\n\n',
      'event:output\ndata:{"response":"","reasoning_content":null,"tool_calls":[{"index":0,"id":"","type":"","function_call":{"name":"","arguments":"{\\"text\\": \\"hi\\"}"}}]}\n\n',
      DONE,
    ]
    const payloads = frames.flatMap(f => t.push(f)).concat(t.finish())
    const chunks = payloads.slice(0, -1).map(parse)
    const first = chunks[1]?.choices[0]?.delta['tool_calls'] as Array<Record<string, unknown>>
    expect(first?.[0]).toMatchObject({ index: 0, type: 'function', id: 'call_1', function: { name: 'echo', arguments: '' } })
    const second = chunks[2]?.choices[0]?.delta['tool_calls'] as Array<Record<string, unknown>>
    expect(second?.[0]).toMatchObject({ index: 0, type: 'function', function: { arguments: '{"text": "hi"}' } })
    expect(second?.[0] !== undefined && 'id' in second[0]).toBe(false)
    expect(chunks.at(-1)?.choices[0]?.finish_reason).toBe('tool_calls')
  })

  it('raises the upstream error frame as a client failure instead of a silent stop', () => {
    const t = translator()
    expect(() => t.push('event:error\ndata:{"code":4001,"message":"We\'re sorry, the param is invalid. Please try with a valid param.","extra":null}\n\n'))
      .toThrowError(/param is invalid/)
    expect(() => t.finish()).toThrowError(/param is invalid/)
  })

  it('describes a 4031 quota refusal that carries an empty message and a JSON extra', () => {
    const t = translator()
    const extra = JSON.stringify({ dimension: 'daily', quota: 58, used: 58, next_flash: 1797955200000 })
    const frame = `event:error\ndata:${JSON.stringify({ code: 4031, message: '', extra })}\n\n`
    expect(() => t.push(frame)).toThrowError(/daily quota exhausted \(used 58\/58\), resets at 2026-12-22T16:00:00\.000Z code 4031/)
  })

  it('reports accepted calls once and the quota facts carried by a 4031 error', () => {
    let calls = 0
    const quotas: unknown[] = []
    const hooks = {
      onCall: () => { calls += 1 },
      onQuota: (snapshot: unknown) => { quotas.push(snapshot) },
    }
    const accepted = new TraeToOpenAiTranslator({ id: 'chatcmpl-test', model: 'deepseek-v4.1-flash', now: () => 42, ...hooks })
    accepted.push(META)
    accepted.push(OUTPUT_TEXT)
    accepted.push(DONE)
    accepted.finish()
    expect(calls).toBe(1)
    const refused = new TraeToOpenAiTranslator({ id: 'chatcmpl-test', model: 'deepseek-v4.1-flash', now: () => 42, ...hooks })
    const extra = JSON.stringify({ dimension: 'daily', quota: 58, used: 58, next_flash: 1797955200000 })
    expect(() => refused.push(`event:error\ndata:${JSON.stringify({ code: 4031, message: '', extra })}\n\n`)).toThrow()
    expect(calls).toBe(1)
    expect(quotas).toEqual([{ quota: 58, used: 58, dimension: 'daily', resetsAtMs: 1797955200000 }])
  })

  it('passes already-OpenAI-shaped chunks through unchanged', () => {
    const t = translator()
    const chunk = 'data: {"choices":[{"delta":{"content":"hi"},"finish_reason":"stop"}]}\n\n'
    expect(t.push(chunk)).toEqual(['{"choices":[{"delta":{"content":"hi"},"finish_reason":"stop"}]}'])
  })

  it('maps TRAE token_usage fields and skips non-usage frames', () => {
    expect(traeUsageToOpenAi({ prompt_tokens: 10, completion_tokens: 5 })).toEqual({
      prompt_tokens: 10, completion_tokens: 5, total_tokens: 15,
    })
    expect(traeUsageToOpenAi({ total_tokens: 9 })).toBeUndefined()
    expect(traeUsageToOpenAi(null)).toBeUndefined()
  })
})
