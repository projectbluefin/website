import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

// The unreferenced-files gate (#1133): knip scoped to files only, wired into
// CI after typecheck. These assertions lock the wiring so the gate cannot be
// silently widened to a full unused-export sweep or dropped from CI, and so
// the orphan that motivated it does not creep back.
const root = resolve(process.cwd())
const knip = JSON.parse(readFileSync(resolve(root, 'knip.json'), 'utf8')) as {
  $schema: string
  entry: string[]
  project: string[]
  ignore?: string[]
  rules: { [rule: string]: string }
}
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
  scripts: { [name: string]: string }
  devDependencies: { [name: string]: string }
}
const ci = load(readFileSync(resolve(root, '.github/workflows/ci.yml'), 'utf8')) as {
  jobs: { test: { steps: { run?: string }[] } }
}

describe('knip unreferenced-files gate', () => {
  it('is scoped to files only', () => {
    expect(knip.rules.files).toBe('error')
    for (const [rule, level] of Object.entries(knip.rules)) {
      if (rule !== 'files') {
        expect(level, `${rule} must stay off: #1133 proposes a files gate, not an exports/deps sweep`).toBe('off')
      }
    }
  })

  it('reaches every production entry point without blanket script entries', () => {
    const joined = knip.entry.join('\n')
    for (const main of [
      'main',
      'dakota-main',
      'server-main',
      'wolves-main',
      'wolves-teaser-main'
    ]) { expect(joined).toContain(main) }
    // Scripts/tests named in package.json, workflows, or the vitest config
    // are entries via knip's own plugins. A blanket entry glob over
    // scripts/ or tests/ would make every helper (e.g. scripts/lib/*)
    // reachable by definition and therefore unflaggable (#1133).
    expect(joined).not.toContain('scripts/')
    expect(joined).not.toContain('tests/')
    // Manual-only scripts belong in `ignore` as specific files, never globs.
    // Current entries are invoked by hand from docs, not by import:
    // scripts/guardian-cards/* (docs/skills/guardian-character-cards),
    // scripts/wolves-cue-at.mjs + wolves-frame-audit.mjs (AGENTS.md /
    // docs/reference/wolves-test-harnesses.md),
    // scripts/tests/fixtures/github-script-runner.mjs (run by path from
    // workflow-sbom-policy.test.ts), and tests/*.mjs harnesses
    // (docs/reference/wolves-test-harnesses.md inventory).
    for (const ignored of knip.ignore ?? []) {
      expect(ignored, `ignore entry ${ignored} must be a specific file, not a glob`).not.toContain('*')
    }
    // The checked scope still covers src/, scripts/, and tests/.
    expect(knip.project.join('\n')).toContain('scripts/')
    expect(knip.project.join('\n')).toContain('tests/')
  })

  it('pins the schema to the installed knip version', () => {
    expect(knip.$schema).toBe(`https://unpkg.com/knip@${pkg.devDependencies.knip}/schema.json`)
  })

  it('is wired into CI after typecheck and as package scripts', () => {
    expect(pkg.scripts['knip:report']).toContain('--include files')
    expect(pkg.scripts.knip).toContain('--include files')
    expect(pkg.devDependencies.knip, 'knip must be exact-pinned like the other devDeps').toMatch(/^\d+\.\d+\.\d+$/)
    const runs = ci.jobs.test.steps.map(s => s.run ?? '')
    const typecheck = runs.findIndex(r => r.includes('npm run typecheck'))
    const knipStep = runs.findIndex(r => r.includes('npm run knip:report'))
    expect(typecheck).toBeGreaterThanOrEqual(0)
    expect(knipStep, 'CI must run the report-only knip step').toBeGreaterThan(typecheck)
  })

  it('keeps the motivating orphan deleted', () => {
    expect(existsSync(resolve(root, 'src/components/wolves/WolvesControlBar.vue'))).toBe(false)
  })

  it('documents the knip check for contributors', () => {
    const agents = readFileSync(resolve(root, 'AGENTS.md'), 'utf8')
    expect(agents).toContain('npm run knip:report')
    expect(agents).toContain('`npm run knip`')
  })
})
