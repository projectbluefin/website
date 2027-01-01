import { readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'vue/compiler-sfc'
import { LangUsersListItems } from '../content'

// Some message keys never appear inside a t('...') call. A page section hands
// the key to a shared component as a plain string prop (tag="Users.Tag") and
// that component calls t(props.tag). Others sit in a list that a template loops
// over. A key en-US.json does not define has nothing to fall back to, so
// vue-i18n renders the key itself. Typecheck does not catch it because the prop
// is only a string.

const root = process.cwd()
const srcDir = resolve(root, 'src')
const enUS: Record<string, unknown> = JSON.parse(
  readFileSync(resolve(srcDir, 'locales/en-US.json'), 'utf8'),
)

// Numeric values of NodeTypes.ELEMENT and NodeTypes.ATTRIBUTE in
// @vue/compiler-core, which is not a direct dependency.
const ELEMENT = 1
const ATTRIBUTE = 6

interface TemplateNode {
  type: number
  tag?: string
  props?: { type: number, name: string, value?: { content: string } }[]
  children?: unknown[]
}

interface KeyRef { source: string, key: string }

function hasMessage(key: string): boolean {
  let node: unknown = enUS
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object' || !Object.keys(node).includes(part)) {
      return false
    }
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string'
}

function missingKeys(refs: KeyRef[]): string[] {
  return refs.filter(ref => !hasMessage(ref.key)).map(ref => `${ref.source}: ${ref.key}`)
}

const vueFiles = readdirSync(srcDir, { recursive: true, encoding: 'utf8' })
  .filter(file => file.endsWith('.vue'))
  .map((file) => {
    const path = join(srcDir, file)
    return {
      path,
      source: readFileSync(path, 'utf8')
    }
  })

// Component name -> props it passes to t(), read from its own t(props.x) calls,
// so a new shared component is covered without being listed here.
const keyProps = new Map<string, Set<string>>()
for (const { path, source } of vueFiles) {
  const names = [
    ...source.matchAll(/\bt\(\s*props\.(\w+)/g)
  ].map(match => match[1])
  if (names.length > 0) {
    keyProps.set(basename(path, '.vue'), new Set(names))
  }
}

function propKeyRefs(source: string, file: string): KeyRef[] {
  const refs: KeyRef[] = []
  const visit = (node: TemplateNode) => {
    const names = node.type === ELEMENT
      ? keyProps.get(node.tag ?? '')
      : undefined
    for (const prop of node.props ?? []) {
      if (names?.has(prop.name) && prop.type === ATTRIBUTE) {
        refs.push({ source: `${file} <${node.tag} ${prop.name}>`, key: prop.value?.content ?? '' })
      }
    }
    for (const child of node.children ?? []) {
      visit(child as TemplateNode)
    }
  }
  const ast = parse(source, { filename: file }).descriptor.template?.ast
  if (ast) {
    visit(ast as unknown as TemplateNode)
  }
  return refs
}

const propRefs = vueFiles.flatMap(({ path, source }) => propKeyRefs(source, relative(root, path)))

const navigationFile = 'src/components/Navigation.vue'
const navigationRefs: KeyRef[] = [
  ...readFileSync(resolve(root, navigationFile), 'utf8').matchAll(/\bname:\s*(['"])(.+?)\1/g),
].map(match => ({ source: navigationFile, key: match[2] }))

const fixHint = 'These keys are not defined in src/locales/en-US.json, so the page shows the key '
  + 'text itself. Fix the key name where it is used, or add the key to en-US.json.'

describe('message keys passed indirectly to t()', () => {
  it('finds the shared components and their callers (guards against a vacuous pass)', () => {
    expect([
      ...keyProps.get('SceneContent') ?? []
    ].sort()).toEqual(['tag', 'text', 'title'])
    expect([
      ...keyProps.get('SceneQuote') ?? []
    ].sort()).toEqual(['author', 'link', 'quote'])
    const keys = propRefs.map(ref => ref.key)
    expect(keys).toEqual(expect.arrayContaining(['Users.Tag', 'Devs.Title', 'Mission.Text.NewBreed']))
    expect(keys).toEqual(expect.arrayContaining(['EvolutionQuote.Quote', 'SpreadQuote.WikiLink']))
    expect(navigationRefs.map(ref => ref.key)).toContain('Navbar.ForYou')
    expect(LangUsersListItems.length).toBeGreaterThan(0)
  })

  it('reports a prop key whose casing does not match en-US.json', () => {
    const refs = propKeyRefs(
      '<template><div><SceneContent tag="Users.tag" title="Users.Title" class="x" /></div></template>',
      'Example.vue',
    )
    expect(missingKeys(refs)).toEqual(['Example.vue <SceneContent tag>: Users.tag'])
  })

  it('every key passed as a string prop exists in en-US.json', () => {
    expect(missingKeys(propRefs), fixHint).toEqual([])
  })

  it('every Navigation link name exists in en-US.json', () => {
    expect(missingKeys(navigationRefs), fixHint).toEqual([])
  })

  it('every LangUsersListItems entry exists in en-US.json', () => {
    const refs = LangUsersListItems.map(key => ({ source: 'src/content.ts', key }))
    expect(missingKeys(refs), fixHint).toEqual([])
  })
})
