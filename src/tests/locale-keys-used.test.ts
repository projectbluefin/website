import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Every literal message key a component asks vue-i18n for must exist in
// en-US.json. A key that does not exist is not a translation gap: vue-i18n has
// nothing to fall back to and renders the key itself, so the page shows (or, in
// an attribute, loads) the literal text. The main-site intro video iframe asked
// for 'Video.URL' while en-US.json defines 'Video.Url', and the embed pointed at
// the string "Video.URL" until the casing was fixed by hand. Typecheck did not
// catch it, so this test does.

const root = process.cwd()
const srcDir = resolve(root, 'src')
const enUS: Record<string, unknown> = JSON.parse(
  readFileSync(resolve(srcDir, 'locales/en-US.json'), 'utf8'),
)

// t('Key'), $t("Key"), tm(`Key`), rt(...), te(...): literal first argument only.
// Template-literal keys built with ${} are dynamic and skipped.
const KEY_CALL = /\b(?:\$t|t|tm|rt|te)\(\s*(['"`])([^'"`$]+)\1/g

function hasKey(messages: Record<string, unknown>, key: string): boolean {
  let node: unknown = messages
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object' || !(part in node)) {
      return false
    }
    node = (node as Record<string, unknown>)[part]
  }
  return true
}

function sourceFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name !== 'tests' && entry.name !== 'locales') {
        files.push(...sourceFiles(path))
      }
    }
    else if (/\.(?:vue|ts)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name)) {
      files.push(path)
    }
  }
  return files
}

interface KeyRef { file: string, key: string }

function literalKeyRefs(source: string): string[] {
  return [
    ...source.matchAll(KEY_CALL)
  ].map(m => m[2])
}

const refs: KeyRef[] = sourceFiles(srcDir).flatMap((file) => {
  const source = readFileSync(file, 'utf8')
  return literalKeyRefs(source).map(key => ({
    file: relative(root, file),
    key
  }))
})

describe('message keys used by components', () => {
  it('finds the literal keys components use (guards against a vacuous pass)', () => {
    expect(refs.length).toBeGreaterThan(50)
    expect(refs.map(ref => ref.file)).toContain('src/components/sections/SectionVideo.vue')
  })

  it('detects a key whose casing does not match en-US.json', () => {
    const [key] = literalKeyRefs(`<iframe :src="t('Video.URL')" />`)
    expect(key).toBe('Video.URL')
    expect(hasKey(enUS, key)).toBe(false)
  })

  it('every literal key exists in en-US.json', () => {
    const missing = refs.filter(ref => !hasKey(enUS, ref.key))
    expect(
      missing.map(ref => `${ref.file}: ${ref.key}`),
      'These keys are not defined in src/locales/en-US.json, so vue-i18n renders the key '
      + 'text itself. Fix the key name in the component, or add the key to en-US.json.',
    ).toEqual([])
  })
})
