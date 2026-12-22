import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import * as CodeBuddy from '../src/index.ts'
import { AccountStore } from '../src/account-store.ts'

it('streams an account-qualified model using its owner while another account is active', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-codebuddy-routing-'))
  vi.stubEnv('DSH_HOME', root)
  const ctx = new Context()
  try {
    const accounts = new AccountStore()
    for (const id of ['one', 'two']) await accounts.add({
      id, uid: id, nickname: id, domain: 'www.codebuddy.cn',
      accessToken: `test-${id}`, refreshToken: 'test', expiresAtMs: Date.now() + 3600_000,
    })
    await accounts.setActive('two')
    vi.spyOn(CodeBuddy.CodeBuddyUpstreamClient.prototype, 'fetchModels')
      .mockResolvedValue([{ id: 'shared', name: 'Shared', contextWindow: 100_000, maxTokens: 1000, supportsImages: false }])
    const sent: { uid: string; model: string }[] = []
    vi.spyOn(CodeBuddy.CodeBuddyUpstreamClient.prototype, 'chatStream').mockImplementation(async (token, body) => {
      sent.push({ uid: token.uid, model: JSON.parse(body).model })
      return { ok: true, response: new Response(
        'data: {"id":"test","choices":[{"index":0,"delta":{"role":"assistant","content":"ok"},"finish_reason":null}]}\n\n'
        + 'data: {"id":"test","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
        { headers: { 'content-type': 'text/event-stream' } }) }
    })
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(CodeBuddy, {})
    await vi.waitFor(() => expect(ctx.llm.listProviders().map(p => p.id)).toContain('codebuddy-cli'))
    expect((await ctx.llm.listModels('codebuddy-cli')).map(m => m.id))
      .toEqual(['account:one:shared', 'account:two:shared'])
    const chunks = []
    for await (const chunk of ctx.llm.stream({
      provider: 'codebuddy-cli', model: 'account:one:shared',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'local routing test' }] }],
    })) chunks.push(chunk)
    expect(sent).toEqual([{ uid: 'one', model: 'shared' }])
    expect(chunks.some(c => c.type === 'text-delta')).toBe(true)
    expect((await accounts.read()).activeId).toBe('two')
  } finally {
    await ctx.fiber.dispose()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true })
  }
})
