import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, LlmModelInfo, LlmResolvedModelInfo, PreparedAdapterCall, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { AccountStore, StoredAccount } from './account-store.ts'
import { accountModelId, parseAccountModelId } from './account-model-route.ts'
export { accountModelId, parseAccountModelId } from './account-model-route.ts'

export interface AccountAdapterOptions {
  provider: 'codebuddy-cli' | 'trae'
  accounts: AccountStore
  /** Fixed-account protocol adapter; never changes the management selection. */
  adapterFor(id: string): Promise<LlmAdapter>
  /** Compatibility route for sessions already using an unqualified model id. */
  fallback: LlmAdapter
  defaultModels?: () => readonly string[] | undefined
}

/** Combine saved account selections while preserving each protocol adapter's wire contract. */
export class AccountModelAdapter extends LlmAdapter {
  private readonly adapters = new Map<string, LlmAdapter>()
  constructor(private readonly options: AccountAdapterOptions) { super() }
  override providerInfo(provider: string) { return this.options.fallback.providerInfo(provider) }
  override providerRetryPolicy(provider: string) { return this.options.fallback.providerRetryPolicy(provider) }
  private owns(account: StoredAccount): boolean {
    return (account.provider ?? 'codebuddy-cli') === this.options.provider
  }
  private async bound(id: string): Promise<LlmAdapter> {
    const account = (await this.options.accounts.read()).accounts[id]
    if (!account || !this.owns(account)) throw new Error('Model account was removed or is unavailable')
    const adapter = await this.options.adapterFor(id)
    this.adapters.set(id, adapter)
    return adapter
  }
  override async listModels(provider: string): Promise<readonly LlmModelInfo[]> {
    const document = await this.options.accounts.read()
    const accounts = Object.values(document.accounts).filter(a => this.owns(a))
    if (accounts.length === 0) return this.options.fallback.listModels(provider)
    const groups = await Promise.all(accounts.map(async account => {
      try {
        const adapter = await this.bound(account.id)
        const models = await adapter.listModels(provider)
        const latest = (await this.options.accounts.read()).accounts[account.id]
        if (!latest || !this.owns(latest)) return []
        const selected = latest.enabledModels === undefined ? this.options.defaultModels?.() : latest.enabledModels
        const all = selected == null || this.options.provider === 'codebuddy-cli' && selected.length === 0
        const kept = models.filter(m => all || selected!.includes(m.id))
        return kept.map(m => ({
          ...m, id: accountModelId(account.id, m.id),
          name: `${m.name} · ${latest.nickname ?? latest.uid ?? latest.id}`,
        }))
      } catch { return [] } // A failed account cannot hide the other accounts.
    }))
    return groups.flat()
  }
  override async resolveModel(provider: string, model: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo> {
    const route = parseAccountModelId(model)
    if (!route) return this.options.fallback.resolveModel(provider, model, signal)
    const adapter = await this.bound(route.account)
    const resolved = await adapter.resolveModel(provider, route.model, signal)
    return { ...resolved, id: model }
  }
  override async prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<PreparedAdapterCall> {
    const route = parseAccountModelId(model)
    if (!route) return this.options.fallback.prepareCall(provider, model, signal)
    const adapter = await this.bound(route.account)
    const prepared = await adapter.prepareCall(provider, route.model, signal)
    return {
      model: { ...prepared.model, id: model },
      // Only the wrapper's route id is translated. The protocol sees its real upstream model.
      stream: options => prepared.stream({ ...options, model: route.model }),
    }
  }
  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const call = await this.prepareCall(options.provider, options.model, options.signal)
    yield* call.stream(options)
  }
  override imageRequestPricing(provider: string, model: string) {
    const route = parseAccountModelId(model)
    return (route ? this.adapters.get(route.account) ?? this.options.fallback : this.options.fallback)
      .imageRequestPricing(provider, route?.model ?? model)
  }
  override imageRequestTarget(...args: Parameters<LlmAdapter['imageRequestTarget']>) {
    const [provider, model, image] = args
    const route = parseAccountModelId(model)
    return (route ? this.adapters.get(route.account) ?? this.options.fallback : this.options.fallback)
      .imageRequestTarget(provider, route?.model ?? model, image)
  }
}
