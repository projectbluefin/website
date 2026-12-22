import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// vite 8 only peers sass ^1.x, so a sass 2 update cannot refresh
// package-lock.json and npm ci fails. renovate.json holds sass below 2 while
// vite is on 8.x. Once vite leaves 8.x this fails CI while the hold is still
// there, so the pull request that moves vite must either remove the hold (the
// new vite peers sass 2) or widen the vite check below (it still doesn't).
const read = (file: string) => JSON.parse(readFileSync(resolve(process.cwd(), file), 'utf8'))

describe('renovate sass hold', () => {
  it('holds sass below v2 only while vite is 8.x', () => {
    const pkg = read('package.json') as { devDependencies?: Record<string, string>, dependencies?: Record<string, string> }
    const vite = pkg.devDependencies?.vite ?? pkg.dependencies?.vite ?? ''
    const config = read('renovate.json') as { packageRules?: { matchDepNames?: string[], allowedVersions?: string }[] }
    const rule = config.packageRules?.find(r => r.matchDepNames?.includes('sass'))
    if (!/^[\^~]?8\./.test(vite)) {
      expect(
        rule,
        `vite is now ${vite}, but renovate.json still holds sass below v2. If this vite peers sass 2, remove the sass packageRule from renovate.json. If it still only peers sass ^1.x, widen the vite check in scripts/tests/sass-hold.test.ts to cover it.`,
      ).toBeUndefined()
      return
    }
    expect(
      rule?.allowedVersions,
      `vite ${vite} only peers sass ^1.x. Add a renovate.json packageRule with matchDepNames ["sass"] and allowedVersions "<2.0.0".`,
    ).toBe('<2.0.0')
  })
})
