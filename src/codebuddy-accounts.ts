import type { Context } from '@deepseek-ai/cordis'
import { AccountModelAdapter } from './account-adapter.ts'
import type { AccountStore } from './account-store.ts'
import { CodeBuddyCredentialStore } from './auth.ts'
import { CodeBuddyCatalog } from './catalog.ts'
import { createCodeBuddyAdapter, type CodeBuddyAdapterOptions, type CodeBuddyAdapter } from './adapter.ts'
import { createCodeBuddyShim, type CodeBuddyShim } from './shim.ts'
import { CodeBuddyUpstreamClient } from './upstream.ts'

export function createCodeBuddyAccounts(ctx: Context, accounts: AccountStore,
  fallback: CodeBuddyAdapterOptions, legacy: CodeBuddyAdapter): AccountModelAdapter {
  const entries = new Map<string, Promise<{
    adapter: ReturnType<typeof createCodeBuddyAdapter>
    refresh(): Promise<void>
  }>>()
  const shims = new Set<CodeBuddyShim>()
  let stopped = false
  ctx.effect(() => () => {
    stopped = true
    for (const shim of shims) void shim.close()
  })
  return new AccountModelAdapter({
    provider: 'codebuddy-cli', accounts,
    fallback: legacy.adapter,
    ...(fallback.enabledModels ? { defaultModels: fallback.enabledModels } : {}),
    adapterFor: async id => {
      if (stopped) throw new Error('Plugin stopped')
      let entry = entries.get(id)
      if (!entry) {
        entry = (async () => {
          const client = new CodeBuddyUpstreamClient()
          const store = new CodeBuddyCredentialStore({ accountStore: accounts, accountId: id,
            refresh: token => client.refreshToken(token) })
          const catalog = new CodeBuddyCatalog()
          catalog.set([])
          const shim = createCodeBuddyShim({ store, client, catalog, logger: ctx.logger })
          shims.add(shim)
          await shim.ready
          if (stopped) throw new Error('Plugin stopped')
          const adapter = createCodeBuddyAdapter({ ...fallback, store, catalog, shim, enabledModels: () => undefined })
          let at = 0
          let loading: Promise<void> | undefined
          const refresh = async () => {
            if (Date.now() - at < 300_000) return
            loading ??= (async () => {
              const token = await store.resolve()
              const models = await client.fetchModels(token)
              if (!(await accounts.read()).accounts[id]) throw new Error('Account removed')
              catalog.set([...models]); at = Date.now(); adapter.invalidate()
            })().finally(() => { loading = undefined })
            await loading
          }
          return { adapter, refresh }
        })()
        entries.set(id, entry)
        entry.catch(() => { entries.delete(id) })
      }
      const value = await entry
      await value.refresh()
      return value.adapter.adapter
    },
  })
}
