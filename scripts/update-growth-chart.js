#!/usr/bin/env node

/**
 * Download the latest Bluefin growth chart SVG from ublue-os/countme main
 * and recolor it for the site theme.
 *
 * Security: the downloaded SVG is checked by assertSafeSvg() to reject
 * active elements, event handlers, script/HTML URIs, and external hrefs
 * before recoloring and writing.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(__dirname, '../src/assets/svg/growth_bluefins.svg')

const CHART_URL = 'https://raw.githubusercontent.com/ublue-os/countme/main/growth_bluefins.svg'

const RECOLOR = [
  [/#ffffff/g, '#0c1016'],
  [/#cccccc/g, '#272727'],
  [/#616161/g, '#bdbdbd'],
  [/#77aadd/g, '#4285f4'],
  [/(<g\s+id="text_\d+")>(\s*<!--\s*Weekly Active Devices\s*-->)/g, '$1 style="fill: #bdbdbd">$2'],
]

const ACTIVE_ELEMENTS = /<(?:script|foreignObject|iframe|object|embed|animate|set)[\s>]/i
const EVENT_HANDLERS = /\bon[a-z]+\s*=/i
const SCRIPT_URIS = /(?:javascript|vbscript):|data:text\/html/i
const EXTERNAL_HREF = /(?:xlink:)?href\s*=\s*["']\s*(?!#)/i

export function recolor(svg) {
  let out = svg
  for (const [from, to] of RECOLOR) {
    out = out.replace(from, to)
  }
  return out
}

export function assertSafeSvg(svg) {
  if (
    !/^\s*(?:<\?xml[^>]*\?>\s*)?(?:<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(svg)
    || !/<\/svg>\s*$/i.test(svg)
  ) {
    throw new Error('download is not an SVG document')
  }
  if (
    ACTIVE_ELEMENTS.test(svg)
    || EVENT_HANDLERS.test(svg)
    || SCRIPT_URIS.test(svg)
    || EXTERNAL_HREF.test(svg)
  ) {
    throw new Error('growth chart SVG contains scriptable or external content; refusing to deploy')
  }
}

async function main() {
  const res = await fetch(CHART_URL)
  if (!res.ok) {
    throw new Error(`growth chart fetch failed: ${res.status} ${res.statusText}`)
  }
  const svg = await res.text()

  assertSafeSvg(svg)
  fs.writeFileSync(OUT, recolor(svg))
  console.info('[growth-chart] wrote', OUT)
}

if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  main().catch((e) => {
    console.error('[growth-chart] fatal:', e.message)
    process.exit(1)
  })
}
