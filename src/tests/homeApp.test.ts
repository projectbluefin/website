import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import App from '../App.vue'
import { DEFAULT_LOCALE, setLocale } from '../composables/useLocale'
import { i18n } from '../locales/schema'

class FakeImage {
  static created: FakeImage[] = []
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  src = ''

  constructor() {
    FakeImage.created.push(this)
  }
}

let wrapper: ReturnType<typeof mountApp> | undefined

// The sections are real, not stubbed: the menu targets below only mean
// something when checked against the markup the page renders.
function mountApp() {
  return mount(App, {
    global: {
      plugins: [i18n]
    }
  })
}

function pageShown() {
  const page = wrapper!.get('.scene-components').element.parentElement as HTMLElement
  return page.style.display !== 'none'
}

function loaderShown() {
  return wrapper!.find('.page-loading').exists()
}

function currentLocale() {
  return (i18n.global as unknown as { locale: string }).locale
}

// Let Promise.all/finally settle without passing the 100 ms reveal delay.
async function settleImages() {
  await vi.advanceTimersByTimeAsync(0)
}

describe('app.vue (home page)', () => {
  beforeEach(() => {
    FakeImage.created = []
    vi.stubGlobal('Image', FakeImage)
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    vi.useFakeTimers()
    window.history.replaceState(null, '', '/')
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    window.history.replaceState(null, '', '/')
    setLocale(DEFAULT_LOCALE)
  })

  describe('loading gate', () => {
    it('keeps the loader up while one image is still pending', async () => {
      wrapper = mountApp()
      expect(FakeImage.created.length).toBeGreaterThan(1)

      FakeImage.created.slice(1).forEach(img => img.onload?.())
      await vi.advanceTimersByTimeAsync(10_000)

      expect(loaderShown()).toBe(true)
      expect(pageShown()).toBe(false)
    })

    it('reveals the page 100 ms after every image loads', async () => {
      wrapper = mountApp()

      FakeImage.created.forEach(img => img.onload?.())
      await settleImages()
      await vi.advanceTimersByTimeAsync(99)
      expect(loaderShown()).toBe(true)

      await vi.advanceTimersByTimeAsync(1)
      expect(loaderShown()).toBe(false)
      expect(pageShown()).toBe(true)
    })

    it('still reveals the page when every image fails to load', async () => {
      wrapper = mountApp()

      FakeImage.created.forEach(img => img.onerror?.())
      await settleImages()
      await vi.advanceTimersByTimeAsync(100)

      expect(loaderShown()).toBe(false)
      expect(pageShown()).toBe(true)
    })
  })

  describe('locale selection', () => {
    it('prefers ?lang= over the browser language', async () => {
      vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('ja-JP')
      window.history.replaceState(null, '', '/?lang=de-DE')
      wrapper = mountApp()
      await nextTick()

      expect(currentLocale()).toBe('de-DE')
    })

    it('uses the browser language without ?lang=', () => {
      vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('zh-CN')
      wrapper = mountApp()

      expect(currentLocale()).toBe('zh-Hans')
    })
  })

  it('has a section on the page for every in-page link', () => {
    wrapper = mountApp()

    const targets = wrapper.findAll('a[href^="#"]').map(link => link.attributes('href')!)
    expect(targets).toEqual(expect.arrayContaining(['#scene-users', '#scene-community']))
    // A target without a section makes the click do nothing, with no error.
    expect(targets.filter(target => !wrapper!.find(target).exists())).toEqual([])
  })

  it('shows the same intro video in the poster as in the translated embed URL', () => {
    wrapper = mountApp()

    const iframe = wrapper.get('#scene-video iframe')
    const videoId = /\/embed\/([\w-]+)/.exec(iframe.attributes('src')!)?.[1]
    expect(videoId).toBeTruthy()

    // Browsers render srcdoc instead of src, so visitors play the ID written
    // there. Changing only the locale URL would leave the old video in place.
    const srcdoc = iframe.attributes('srcdoc')!
    const posterIds = [
      ...srcdoc.matchAll(/\/(?:embed|vi)\/([\w-]+)/g)
    ].map(match => match[1])
    expect(posterIds).toEqual([videoId, videoId])
  })
})
