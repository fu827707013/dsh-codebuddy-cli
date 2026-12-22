import { vi } from 'vitest'
// Existing CodeBuddy host tests must not discover this computer's TRAE login.
// The TRAE lifecycle is verified separately against an isolated host.
vi.mock('../vendor/trae/src/auth.ts', async importOriginal => {
  const original = await importOriginal<typeof import('../vendor/trae/src/auth.ts')>()
  return { ...original, TraeCredentialStore: class { async current() { return undefined } } }
})
