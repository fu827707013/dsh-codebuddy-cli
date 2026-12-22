/** Shared routing syntax; safe to import in both host and browser bundles. */
export function accountModelId(account: string, model: string): string {
  return `account:${encodeURIComponent(account)}:${encodeURIComponent(model)}`
}
export function parseAccountModelId(value: string): { account: string; model: string } | undefined {
  if (!value.startsWith('account:')) return undefined
  const match = /^account:([^:]+):([^:]+)$/.exec(value)
  if (!match) throw new Error('Invalid account model route')
  try { return { account: decodeURIComponent(match[1]!), model: decodeURIComponent(match[2]!) } }
  catch { throw new Error('Invalid account model route') }
}
