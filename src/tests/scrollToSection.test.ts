import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scrollToSection } from '../utils/scrollToSection'

const originalScrollIntoView = Element.prototype.scrollIntoView

describe('scrollToSection', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('smooth-scrolls a non-focusable section, focuses it without scrolling, and cleans up tabindex on blur', () => {
    const section = document.createElement('section')
    section.id = 'scene-picker'
    document.body.appendChild(section)

    let tabIndexWhenFocused: string | null = null
    const originalFocus = section.focus.bind(section)
    const focusSpy = vi.spyOn(section, 'focus').mockImplementation((options) => {
      tabIndexWhenFocused = section.getAttribute('tabindex')
      originalFocus(options)
    })

    scrollToSection('#scene-picker')

    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([section])
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' })
    expect(tabIndexWhenFocused).toBe('-1')
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true })
    expect(document.activeElement).toBe(section)
    expect(section.getAttribute('tabindex')).toBe('-1')

    section.blur()
    expect(section.hasAttribute('tabindex')).toBe(false)
  })

  it('preserves an explicit tabindex attribute on blur', () => {
    const section = document.createElement('section')
    section.id = 'scene-mission'
    section.setAttribute('tabindex', '-1')
    document.body.appendChild(section)

    scrollToSection('#scene-mission')
    expect(document.activeElement).toBe(section)

    section.blur()
    expect(section.getAttribute('tabindex')).toBe('-1')
  })

  it('does not add tabindex to an already focusable target', () => {
    const button = document.createElement('button')
    button.id = 'scene-target'
    document.body.appendChild(button)

    scrollToSection('#scene-target')
    expect(document.activeElement).toBe(button)
    expect(button.hasAttribute('tabindex')).toBe(false)

    button.blur()
    expect(button.hasAttribute('tabindex')).toBe(false)
  })

  it('removes temporary tabindex immediately if focus does not land on the target', () => {
    const section = document.createElement('section')
    section.id = 'scene-hidden'
    document.body.appendChild(section)

    vi.spyOn(section, 'focus').mockImplementation(() => {})

    scrollToSection('#scene-hidden')
    expect(document.activeElement).not.toBe(section)
    expect(section.hasAttribute('tabindex')).toBe(false)
  })

  it('does nothing when no element matches the selector', () => {
    expect(() => scrollToSection('#does-not-exist')).not.toThrow()
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  })
})
