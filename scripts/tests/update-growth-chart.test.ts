import { describe, expect, it } from 'vitest'
import { assertSafeSvg, recolor } from '../update-growth-chart.js'

describe('update-growth-chart helpers', () => {
  it('recolors the upstream palette and Weekly Active Devices title regardless of tick ID', () => {
    const out = recolor(
      '<svg><rect fill="#ffffff"/><g id="text_18">\n<!-- Weekly Active Devices -->\n<text>Weekly Active Devices</text></g></svg>',
    )
    expect(out).toContain('#0c1016')
    expect(out).toContain('<g id="text_18" style="fill: #bdbdbd">\n<!-- Weekly Active Devices -->')
    expect(out).not.toContain('#ffffff')

    const shifted = recolor('<svg><g id="text_24"><!-- Weekly Active Devices --></g></svg>')
    expect(shifted).toContain('<g id="text_24" style="fill: #bdbdbd"><!-- Weekly Active Devices --></g>')
  })

  it('accepts a plain SVG document including internal glyph xlink:href fragments', () => {
    expect(() =>
      assertSafeSvg('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><use xlink:href="#DejaVuSans-30"/></svg>'),
    ).not.toThrow()
  })

  it('rejects non-SVG content', () => {
    expect(() => assertSafeSvg('<html><body>nope</body></html>')).toThrow(/not an SVG/)
  })

  it('rejects SVGs with script or active elements', () => {
    expect(() => assertSafeSvg('<svg><script>alert(1)</script></svg>')).toThrow(/refusing to deploy/)
    expect(() => assertSafeSvg('<svg><foreignObject><body/></foreignObject></svg>')).toThrow(/refusing to deploy/)
  })

  it('rejects SVGs with event-handler attributes', () => {
    expect(() => assertSafeSvg('<svg onload="alert(1)"><rect/></svg>')).toThrow(/refusing to deploy/)
    expect(() => assertSafeSvg('<svg><rect onerror="alert(1)"/></svg>')).toThrow(/refusing to deploy/)
  })

  it('rejects SVGs with javascript URIs or external hrefs', () => {
    expect(() => assertSafeSvg('<svg><a href="javascript:alert(1)"><rect/></a></svg>')).toThrow(/refusing to deploy/)
    expect(() => assertSafeSvg('<svg><use href="https://evil.example/a.svg#x"/></svg>')).toThrow(/refusing to deploy/)
  })
})
