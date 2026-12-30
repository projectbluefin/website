import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Browsers ignore an integrity value they cannot parse and run the script
// unchecked, so a malformed value looks protected but is not (#1215).
const DIGEST_BYTES: Record<string, number> = { sha256: 32, sha384: 48, sha512: 64 }

function integrityProblem(tag: string): string | null {
  const integrity = tag.match(/\sintegrity="([^"]*)"/i)?.[1] ?? ''
  const [, algorithm, digest] = integrity.match(/^(sha256|sha384|sha512)-([A-Z0-9+/]+={0,2})$/i) ?? []
  if (!algorithm || !digest) {
    return 'integrity must be sha256-, sha384- or sha512- followed by a base64 digest'
  }
  if (Buffer.from(digest, 'base64').length !== DIGEST_BYTES[algorithm.toLowerCase()]) {
    return `integrity digest has the wrong length for ${algorithm}`
  }
  if (digest === createHash(algorithm).update('').digest('base64')) {
    return 'integrity is the digest of an empty file'
  }
  if (!/\scrossorigin(?:="(?:anonymous)?")?[\s>]/i.test(tag)) {
    return 'crossorigin="anonymous" is required for a cross-origin integrity check'
  }
  return null
}

function externalScripts(html: string): string[] {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .match(/<script\b[^>]*\ssrc\s*=\s*["']?(?:https?:)?\/\/[^>]*>/gi) ?? []
}

describe('external script integrity', () => {
  it('every outside script in a committed page has a usable integrity value', () => {
    const pages = execFileSync('git', ['ls-files', '*.html'], { encoding: 'utf8' })
      .split('\n')
      .filter(page => page && !page.startsWith('scripts/tests/fixtures/'))
    const problems = pages.flatMap(page =>
      externalScripts(readFileSync(page, 'utf8')).flatMap((tag) => {
        const problem = integrityProblem(tag)
        return problem
          ? [`${page}: ${problem}: ${tag}`]
          : []
      }))

    expect(pages).toContain('public/contributors.html')
    expect(problems).toEqual([])
  })

  it('finds outside scripts however the src is quoted, and skips local or commented ones', () => {
    expect(externalScripts('<script src="https://cdn.example/a.js"></script>')).toHaveLength(1)
    expect(externalScripts('<script async src=\'//cdn.example/a.js\'></script>')).toHaveLength(1)
    expect(externalScripts('<script src=https://cdn.example/a.js></script>')).toHaveLength(1)
    expect(externalScripts('<script src="/src/main.ts"></script>')).toEqual([])
    expect(externalScripts('<!-- <script src="https://cdn.example/a.js"></script> -->')).toEqual([])
  })

  it('rejects values a browser would ignore or that match nothing', () => {
    const empty = createHash('sha512').update('').digest('base64')
    const good = createHash('sha384').update('x').digest('base64')
    const tag = (attributes: string) => `<script src="https://cdn.example/a.js" ${attributes}>`

    expect(integrityProblem(tag(''))).toContain('must be sha256-')
    expect(integrityProblem(tag(`integrity="${empty}" crossorigin="anonymous"`))).toContain('must be sha256-')
    expect(integrityProblem(tag(`integrity="sha512-${empty}" crossorigin="anonymous"`))).toContain('empty file')
    expect(integrityProblem(tag(`integrity="sha512-${good}" crossorigin="anonymous"`))).toContain('wrong length')
    expect(integrityProblem(tag(`integrity="sha384-${good}"`))).toContain('crossorigin')
    expect(integrityProblem(tag(`integrity="sha384-${good}" crossorigin="anonymous"`))).toBeNull()
  })
})
