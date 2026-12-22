import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LlmAdapter, type GenerateOptions, type StreamChunk } from '@deepseek-ai/dsh-llm'
import { AccountStore } from '../src/account-store.ts'
import { AccountModelAdapter, accountModelId, parseAccountModelId } from '../src/account-adapter.ts'
import { CodeBuddyCredentialStore } from '../src/auth.ts'

let root: string | undefined
afterEach(async () => {
  vi.unstubAllEnvs()
  if (root) await rm(root, { recursive: true, force: true })
})
async function setup() {
  root = await mkdtemp(join(tmpdir(), 'dsh-account-models-'))
  vi.stubEnv('DSH_HOME', root)
  const accounts = new AccountStore()
  for (const id of ['one', 'two', 'trae']) await accounts.add({
    id, uid: id, nickname: id, domain: 'cn',
    ...(id === 'trae' ? { provider: 'trae' as const,
      trae: { userId: id, accessToken: 'test', host: 'https://api.trae.cn', expiresAtMs: Date.now() + 3600_000,
        edition: 'cn' as const, source: 'dsh' as const } } : {}),
    accessToken: `test-${id}`, refreshToken: 'test-refresh', expiresAtMs: Date.now() + 3600_000,
  })
  return accounts
}
class FakeAdapter extends LlmAdapter {
  constructor(readonly id: string, private readonly sent: string[]) { super() }
  override async listModels(provider: string) {
    return ['shared', 'extra'].map(id => ({ provider, id, name: id }))
  }
  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.sent.push(`${this.id}:${options.model}`)
  }
}
describe('account model routes', () => {
  it('round-trips model and account ids without ambiguity', () => {
    expect(parseAccountModelId(accountModelId('a:b/中', 'c:d/e'))).toEqual({ account: 'a:b/中', model: 'c:d/e' })
    expect(parseAccountModelId('legacy')).toBeUndefined()
    expect(() => parseAccountModelId('account:a:%zz')).toThrow()
  })
  it('advertises saved selections from every account with unique routes', async () => {
    const accounts = await setup()
    await accounts.setModels('one', ['shared'])
    await accounts.setModels('two', ['shared', 'extra'])
    const adapter = new AccountModelAdapter({
      provider: 'codebuddy-cli', accounts, fallback: new FakeAdapter('legacy', []),
      adapterFor: async id => new FakeAdapter(id, []),
    })
    const rows = await adapter.listModels('codebuddy-cli')
    expect(rows.map(m => m.id)).toEqual(['account:one:shared', 'account:two:shared', 'account:two:extra'])
    expect(rows.map(m => m.name)).toEqual(['shared · one', 'shared · two', 'extra · two'])
    await accounts.setActive('two')
    expect(await adapter.listModels('codebuddy-cli')).toEqual(rows)
    await accounts.setModels('two', ['retired'])
    expect(await adapter.listModels('codebuddy-cli')).toEqual([rows[0]])
  })
  it('freezes the selected account and sends the original model without changing activeId', async () => {
    const accounts = await setup()
    const sent: string[] = []
    const adapter = new AccountModelAdapter({
      provider: 'codebuddy-cli', accounts, fallback: new FakeAdapter('legacy', sent),
      adapterFor: async id => new FakeAdapter(id, sent),
    })
    const model = accountModelId('one', 'shared')
    const prepared = await adapter.prepareCall('codebuddy-cli', model)
    await accounts.setActive('two')
    for await (const _ of prepared.stream({ provider: 'codebuddy-cli', model, messages: [] })) { /* consume */ }
    expect(sent).toEqual(['one:shared'])
    expect(prepared.model.id).toBe(model)
    expect((await accounts.read()).activeId).toBe('two')
    await accounts.remove('one')
    await expect(adapter.prepareCall('codebuddy-cli', model)).rejects.toThrow('removed')
  })
  it('isolates empty TRAE selections and account failures', async () => {
    const accounts = await setup()
    await accounts.setModels('trae', [])
    const adapter = new AccountModelAdapter({
      provider: 'trae', accounts, fallback: new FakeAdapter('legacy', []),
      adapterFor: async id => new FakeAdapter(id, []),
    })
    expect(await adapter.listModels('trae')).toEqual([])
    const cb = new AccountModelAdapter({
      provider: 'codebuddy-cli', accounts, fallback: new FakeAdapter('legacy', []),
      adapterFor: async id => { if (id === 'one') throw new Error('offline'); return new FakeAdapter(id, []) },
    })
    expect((await cb.listModels('codebuddy-cli')).map(m => m.id)).toEqual(['account:two:shared', 'account:two:extra'])
  })
  it('resolves and refreshes only the bound CodeBuddy account', async () => {
    const accounts = await setup()
    await accounts.setActive('two')
    await accounts.updateTokens('one', { accessToken: 'test-one', expiresAtMs: Date.now() - 1 })
    const refresh = vi.fn(async token => {
      expect(token.uid).toBe('one')
      return { accessToken: 'test-one-refreshed', expiresInSec: 3600 }
    })
    const store = new CodeBuddyCredentialStore({ accountId: 'one', accountStore: accounts, refresh })
    expect((await store.resolve()).accessToken).toBe('test-one-refreshed')
    expect((await accounts.credentialFor('two'))?.accessToken).toBe('test-two')
    expect((await accounts.read()).activeId).toBe('two')
  })
})
