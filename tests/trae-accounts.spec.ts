import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, it, expect, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import { AccountStore } from '../src/account-store.ts'
import { applyTraeIntegration } from '../src/trae-integration.ts'
import { TraeSoloUpstreamClient } from '../vendor/trae/src/solo.ts'
import { TraeSoloRemoteCatalogClient } from '../vendor/trae/src/solo-remote.ts'
import { TraeUsageClient } from '../vendor/trae/src/usage.ts'
import type { TraeCredential } from '../vendor/trae/src/auth.ts'

function credentialOf(client: unknown): Promise<TraeCredential> {
  return (client as { options: { credential(): Promise<TraeCredential> } }).options.credential()
}

describe('TRAE accounts in the existing plugin', () => {
  it('isolates catalog, model selection, balance and daily guards across switches', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-trae-accounts-'))
    vi.stubEnv('DSH_HOME', root)
    const ctx = new Context()
    try {
      await ctx.plugin(LlmRuntime)
      const accounts = new AccountStore()
      for (const id of ['one', 'two']) await accounts.add({
        id, uid: id, nickname: id, domain: 'cn', provider: 'trae',
        accessToken: `token-${id}`, refreshToken: '', expiresAtMs: Date.now() + 3600_000,
        trae: { accessToken: `token-${id}`, userId: id, host: 'https://api.trae.cn',
          expiresAtMs: Date.now() + 3600_000, edition: 'cn', source: 'dsh' },
      })
      vi.spyOn(TraeSoloUpstreamClient.prototype, 'fetchModels').mockResolvedValue([])
      vi.spyOn(TraeSoloRemoteCatalogClient.prototype, 'fetchModels').mockImplementation(async function (this: TraeSoloRemoteCatalogClient) {
        const token = await credentialOf(this)
        return [{ id: `model-${token.userId}`, name: token.userId, multimodal: false,
          contextWindow: 200_000, reasoningSupported: false }]
      })
      vi.spyOn(TraeUsageClient.prototype, 'snapshot').mockImplementation(async function (this: TraeUsageClient) {
        const token = await credentialOf(this)
        return { isCreditsBilling: true, isDollarUsageBilling: false, isPayFreshman: false,
          inTrial: false, trialEndTimeMs: 0, packs: [], summary: {
            totalAmount: token.userId === 'one' ? 100 : 200, consumedAmount: 10, consumptionRatio: 0.1 } }
      })
      const checked: string[] = []
      vi.spyOn(TraeUsageClient.prototype, 'checkinStatus').mockImplementation(async function (this: TraeUsageClient) {
        checked.push((await credentialOf(this)).userId)
        return { checkedIn: false, didCheckedIn: true, enabled: true, credits: 100 }
      })
      const claim = vi.spyOn(TraeUsageClient.prototype, 'claimCheckin')
      const service = applyTraeIntegration(ctx, accounts)
      await service.ready
      expect((await service.selection()).choices.map(m => m.id)).toEqual(['model-one'])
      expect((await service.status() as { credits: { total: number } }).credits.total).toBe(90)
      await service.setModels([])
      expect((await ctx.llm.listModels('trae')).map(m => m.id)).toEqual(['account:two:model-two'])
      await accounts.setActive('two')
      await service.accountChanged()
      expect((await service.selection()).choices.map(m => m.id)).toEqual(['model-two'])
      expect((await ctx.llm.listModels('trae')).map(m => m.id)).toEqual(['account:two:model-two'])
      expect((await service.status() as { credits: { total: number } }).credits.total).toBe(190)
      expect(await service.status('one')).toMatchObject({ credits: { total: 90 },
        catalog: { names: { 'model-one': 'one' } } })
      expect((await accounts.read()).activeId).toBe('two')
      expect((await service.selection()).choices.map(m => m.id)).toEqual(['model-two'])
      expect(await service.status('removed')).toEqual({ status: 'signed-out' })
      expect((await service.stats()).summary.usageToday).toBeNull()
      expect(await service.checkIn('one')).toMatchObject({ status: 'already', message: '此设备今天已参与签到' })
      await service.checkIn('two')
      await service.checkIn('one')
      expect(checked).toEqual(['one', 'two'])
      expect(claim).not.toHaveBeenCalled()
      await accounts.setActive('one')
      await service.accountChanged()
      expect((await service.selection()).choices[0]?.enabled).toBe(false)
      expect((await ctx.llm.listModels('trae')).map(m => m.id)).toEqual(['account:two:model-two'])
    } finally {
      await ctx.fiber.dispose()
      vi.restoreAllMocks()
      vi.unstubAllEnvs()
      await rm(root, { recursive: true, force: true })
    }
  })
})
