import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// projectbluefin/renovate-config enables automerge for digest, pin, patch and
// minor updates. This repository's policy is that only pin/pinDigest updates
// merge without a person, so renovate.json has to override the inherited
// setting. Renovate applies matching packageRules in order and the last
// automerge value wins, which is what this test evaluates.
interface PackageRule {
  description?: string
  matchUpdateTypes?: string[]
  automerge?: boolean
  [selector: string]: unknown
}

const UPDATE_TYPES = [
  'major',
  'minor',
  'patch',
  'digest',
  'pin',
  'pinDigest',
] as const

// Only these updates may ever set automerge: true. Any other update type,
// including ones Renovate adds later, is a violation.
const AUTOMERGE_UPDATE_TYPES: Record<string, true> = {
  pin: true,
  pinDigest: true,
}

// A rule that also selects by manager, dep type or name cannot be evaluated
// for an update type alone, so effectiveAutomerge skips it. The second test
// below makes sure it cannot hide an automerge decision: such a rule may only
// enable automerge for AUTOMERGE_UPDATE_TYPES.
const OTHER_SELECTORS = [
  'matchManagers',
  'matchDepTypes',
  'matchDepNames',
  'matchDatasources',
  'matchPackageNames',
]

function effectiveAutomerge(rules: PackageRule[], updateType: string): boolean | undefined {
  let effective: boolean | undefined
  for (const rule of rules) {
    if (rule.matchUpdateTypes && !rule.matchUpdateTypes.includes(updateType)) {
      continue
    }
    if (OTHER_SELECTORS.some(selector => selector in rule)) {
      continue
    }
    if (typeof rule.automerge === 'boolean') {
      effective = rule.automerge
    }
  }
  return effective
}

const config = JSON.parse(readFileSync(resolve(process.cwd(), 'renovate.json'), 'utf8')) as { packageRules?: PackageRule[] }
const rules = config.packageRules ?? []

describe('renovate automerge policy', () => {
  it('allows only pin and pinDigest updates to merge without a person', () => {
    for (const updateType of UPDATE_TYPES) {
      expect(
        effectiveAutomerge(rules, updateType),
        `automerge for ${updateType} updates`,
      ).toBe(updateType === 'pin' || updateType === 'pinDigest')
    }
  })

  it('never enables automerge for a non-pin update, including in a narrower rule', () => {
    const offenders = rules.filter(rule =>
      rule.automerge === true
      && (rule.matchUpdateTypes ?? UPDATE_TYPES).some(updateType => !AUTOMERGE_UPDATE_TYPES[updateType]),
    )
    expect(
      offenders.map(rule => rule.description ?? JSON.stringify(rule)),
      'renovate.json has a rule that enables automerge for updates other than pin/pinDigest',
    ).toEqual([])
  })

  it('disables automerge for major, minor, patch and digest in one override rule', () => {
    const override = rules.find(rule =>
      rule.automerge === false
      && ['major', 'minor', 'patch', 'digest'].every(updateType => rule.matchUpdateTypes?.includes(updateType)),
    )
    expect(
      override,
      'renovate.json has no rule setting automerge: false for major, minor, patch and digest updates',
    ).toBeDefined()
  })
})
