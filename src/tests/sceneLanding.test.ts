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

  it('smooth-scrolls to the picker instead of following the link', () => {
    const picker = document.createElement('div')
    picker.id = 'scene-picker'
    document.body.appendChild(picker)

    const wrapper = mountLanding()
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    wrapper.get('.btn-wrap a').element.dispatchEvent(click)

    expect(click.defaultPrevented).toBe(true)
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([picker])
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' })
    wrapper.unmount()
  })
})
