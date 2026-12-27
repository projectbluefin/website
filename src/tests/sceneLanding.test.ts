import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SceneLanding from '../components/scenes/SceneLanding.vue'
import { i18n } from '../locales/schema'

const originalScrollIntoView = Element.prototype.scrollIntoView

function mountLanding() {
  return mount(SceneLanding, {
    attachTo: document.body,
    global: {
      plugins: [i18n],
      provide: {
        visibleSection: { value: '' }
      },
    },
  })
}

describe('sceneLanding.vue', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView
    document.body.innerHTML = ''
  })

  it('gives the try link an href so the keyboard can reach it', () => {
    const wrapper = mountLanding()

    // An <a> without href is not in the tab order and ignores Enter.
    expect(wrapper.get('.btn-wrap a').attributes('href')).toBe('#scene-picker')
    wrapper.unmount()
  })

  it('smooth-scrolls to the picker, moves keyboard focus there, and does not follow the link', () => {
    const picker = document.createElement('section')
    picker.id = 'scene-picker'
    document.body.appendChild(picker)
    const focusSpy = vi.spyOn(picker, 'focus')

    const wrapper = mountLanding()
    const tryLink = wrapper.get('.btn-wrap a').element as HTMLAnchorElement
    tryLink.focus()
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    tryLink.dispatchEvent(click)

    expect(click.defaultPrevented).toBe(true)
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([picker])
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' })
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true })
    expect(picker.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(picker)

    picker.blur()
    expect(picker.hasAttribute('tabindex')).toBe(false)
    wrapper.unmount()
  })

  it('smooth-scrolls to the users section and moves keyboard focus there when Discover is clicked', async () => {
    const users = document.createElement('section')
    users.id = 'scene-users'
    document.body.appendChild(users)
    const focusSpy = vi.spyOn(users, 'focus')

    const wrapper = mountLanding()
    const discoverButton = wrapper.get('.btn-wrap button')
    ;(discoverButton.element as HTMLButtonElement).focus()
    await discoverButton.trigger('click')

    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([users])
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' })
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true })
    expect(users.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(users)

    users.blur()
    expect(users.hasAttribute('tabindex')).toBe(false)
    wrapper.unmount()
  })
})
