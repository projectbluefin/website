import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// vite 8 only peers sass ^1.x, so a sass 2 update cannot refresh
// package-lock.json and npm ci fails. renovate.json holds sass below 2 while
// vite is on 8.x. Moving vite to a release that accepts sass 2 means removing
// the hold in the same pull request, so this fails CI until the hold is gone
// from the 8.x check or vite leaves 8.x.
const read = (file: string) => JSON.parse(readFileSync(resolve(process.cwd(), file), 'utf8'))

describe('renovate sass hold', () => {
  it('holds sass below v2 while vite is 8.x', () => {
    const pkg = read('package.json') as { devDependencies?: Record<string, string>, dependencies?: Record<string, string> }
    const vite = pkg.devDependencies?.vite ?? pkg.dependencies?.vite ?? ''
    if (!/^[\^~]?8\./.test(vite)) {
      return
    }
    const config = read('renovate.json') as { packageRules?: { matchDepNames?: string[], allowedVersions?: string }[] }
    const rule = config.packageRules?.find(r => r.matchDepNames?.includes('sass'))
    expect(
      rule?.allowedVersions,
      `vite ${vite} only peers sass ^1.x. Add a renovate.json packageRule with matchDepNames ["sass"] and allowedVersions "<2.0.0".`,
    ).toBe('<2.0.0')
  })
})
