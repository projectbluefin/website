import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { SERVER_VERSIONS } from '../data/server-versions'
import { i18n } from '../locales/schema'

const wrappers: ReturnType<typeof mount>[] = []

interface MountOptions {
  dakotaPackages?: Record<string, string>
  serverPackages?: Record<string, string> | 'offline'
}

async function mountPicker(options: MountOptions = {}) {
  vi.resetModules()
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    if (input.endsWith('/dakota-versions.json')) {
      return {
        ok: true,
        json: async () => ({
          checkedAt: '2026-08-25T00:00:00.000Z',
          status: 'verified',
          sources: [],
          packages: options.dakotaPackages ?? {
            kernel: '7.0.7',
            gnome: '50.2',
            mesa: '26.0.6',
            systemd: '260.2',
            podman: '5.8.2',
            pipewire: '1.6.1',
            flatpak: '1.16.6',
            bootc: '1.15.2',
            tailscale: '1.106.6',
            nvidia: '595.71.05'
          }
        })
      }
    }
    if (input.endsWith('/server-versions.json') && options.serverPackages !== 'offline') {
      return {
        ok: true,
        json: async () => ({
          checkedAt: '2026-12-07T21:00:00.000Z',
          status: 'verified',
          release: 'v26.12.3412',
          packages: options.serverPackages ?? SERVER_VERSIONS
        })
      }
    }
    throw new Error('offline')
  }))

  const { default: SectionPicker } = await import('../components/sections/SectionPicker.vue')
  const wrapper = mount(SectionPicker, {
    global: {
      plugins: [i18n],
      provide: {
        visibleSection: ref('')
      }
    }
  })
  wrappers.push(wrapper)
  return wrapper
}

function versionRows(card: ReturnType<ReturnType<typeof mount>['get']>) {
  return card.findAll('.version-row').map(row => [
    row.get('.version-label').text(),
    row.get('.version-value').text()
  ])
}

const DOWNLOADS_PAGE_URL = 'https://docs.projectbluefin.io/downloads/'
const SERVER_LATEST_RELEASE_URL = 'https://github.com/projectbluefin/server/releases/latest'

describe('sectionPicker.vue', () => {
  afterEach(() => {
    for (const wrapper of wrappers.splice(0)) {
      wrapper.unmount()
    }
    vi.unstubAllGlobals()
  })

  it('renders only Bluefin and Bluefin Server cards in a single download grid', async () => {
    const wrapper = await mountPicker()

    expect(wrapper.find('.classic-download-grid').exists()).toBe(false)
    expect(wrapper.find('.next-generation-section').exists()).toBe(false)

    const cards = wrapper.get('.download-grid').findAll('.card-box')
    expect(cards).toHaveLength(2)
    expect(cards.map(card => card.attributes('href'))).toEqual([DOWNLOADS_PAGE_URL, '/server/'])
    expect(cards.map(card => card.get('.card-title').text())).toEqual(['Bluefin', 'Bluefin Server'])
    expect(wrapper.html()).not.toContain('/dakota/')
  })

  it('marks both Bluefin and Bluefin Server as Beta with no Coming Soon or Alpha badges', async () => {
    const wrapper = await mountPicker()
    await flushPromises()
    const ribbonOf = (href: string) => wrapper.get(`a.card-box[href="${href}"]`).find('.corner-ribbon')

    expect(ribbonOf(DOWNLOADS_PAGE_URL).text()).toBe('Beta')
    expect(ribbonOf('/server/').text()).toBe('Beta')
    expect(wrapper.findAll('.corner-ribbon')).toHaveLength(2)
    expect(wrapper.findAll('.alpha-badge')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('Coming Soon')
    expect(wrapper.text()).not.toContain('Alpha')
    expect(wrapper.text()).not.toContain('The Next Generation')
    expect(wrapper.text()).not.toContain('Classic')
    expect(wrapper.text()).not.toContain('LTS')
    expect(wrapper.text()).not.toContain('Utah')
  })

  it('renders a download button under each card pointing to the latest releases', async () => {
    const wrapper = await mountPicker()
    const columns = wrapper.findAll('.download-card-column')
    expect(columns).toHaveLength(2)

    const bluefinBtn = columns[0].get('a.download-btn')
    expect(bluefinBtn.text()).toBe('Download ISO')
    expect(bluefinBtn.attributes('href')).toBe(DOWNLOADS_PAGE_URL)
    expect(bluefinBtn.attributes('target')).toBeUndefined()
    expect(bluefinBtn.attributes('rel')).toBeUndefined()

    const serverBtn = columns[1].get('a.download-btn')
    expect(serverBtn.text()).toBe('Download Latest Release')
    expect(serverBtn.attributes('href')).toBe(SERVER_LATEST_RELEASE_URL)
    expect(serverBtn.attributes('target')).toBeUndefined()
    expect(serverBtn.attributes('rel')).toBeUndefined()
  })

  it('renders the older Bluefin documentation note below both cards', async () => {
    const wrapper = await mountPicker()
    const note = wrapper.get('.older-bluefin-note')
    const link = note.get('a')

    expect(note.text()).toBe('Looking for an older Bluefin? Check out the documentation to find what you\'re looking for.')
    expect(link.text()).toBe('the documentation')
    expect(link.attributes('href')).toBe('https://docs.projectbluefin.io/downloads/')
  })

  it('renders Bluefin Server rows from live server-versions.json and falls back to SERVER_VERSIONS', async () => {
    const liveWrapper = await mountPicker({
      serverPackages: {
        ...SERVER_VERSIONS,
        fdsdk: '26.08.3',
        k0s: '1.37.0',
      }
    })
    await flushPromises()
    const liveServer = liveWrapper.get('a.card-box[href="/server/"]')

    expect(versionRows(liveServer)).toEqual([
      ['Base OS', 'FSDK 26.08.3'],
      ['k0s', '1.37.0'],
      ['Kernel', SERVER_VERSIONS.kernel],
      ['kubeadm', SERVER_VERSIONS.kubeadm],
      ['NVIDIA', SERVER_VERSIONS.nvidia],
      ['OpenZFS', SERVER_VERSIONS.zfs],
      ['systemd', SERVER_VERSIONS.systemd]
    ])

    const fallbackWrapper = await mountPicker({ serverPackages: 'offline' })
    await flushPromises()
    const fallbackServer = fallbackWrapper.get('a.card-box[href="/server/"]')

    expect(versionRows(fallbackServer)).toEqual([
      ['Base OS', `FSDK ${SERVER_VERSIONS.fdsdk}`],
      ['k0s', SERVER_VERSIONS.k0s],
      ['Kernel', SERVER_VERSIONS.kernel],
      ['kubeadm', SERVER_VERSIONS.kubeadm],
      ['NVIDIA', SERVER_VERSIONS.nvidia],
      ['OpenZFS', SERVER_VERSIONS.zfs],
      ['systemd', SERVER_VERSIONS.systemd]
    ])
  })

  it('renders Bluefin (Dakota) version rows in docs package-strip order', async () => {
    const wrapper = await mountPicker({
      dakotaPackages: {
        'freedesktop-sdk': '26.08.6',
        'kernel': '7.3.7',
        'gnome': '51.1',
        'mesa': '26.2.5',
        'podman': '6.2.1',
        'systemd': '262.1',
        'pipewire': '1.6.11',
        'flatpak': '1.18.6',
        'bootc': '1.17.5',
        'tailscale': '1.106.6',
        'nvidia': '615.78.08'
      }
    })
    await flushPromises()
    const bluefin = wrapper.get(`a.card-box[href="${DOWNLOADS_PAGE_URL}"]`)

    expect(versionRows(bluefin)).toEqual([
      ['Kernel', '7.3.7'],
      ['GNOME', '51.1'],
      ['Mesa', '26.2.5'],
      ['Podman', '6.2.1'],
      ['NVIDIA', '615.78.08'],
      ['bootc', '1.17.5'],
      ['systemd', '262.1'],
      ['PipeWire', '1.6.11'],
      ['Flatpak', '1.18.6'],
      ['Tailscale', '1.106.6']
    ])
  })

  it('scales alamosaurus artwork to match dakota visible height', async () => {
    const wrapper = await mountPicker()
    const dakotaImage = wrapper.get(`a.card-box[href="${DOWNLOADS_PAGE_URL}"] .card-image`)
    const serverImage = wrapper.get('a.card-box[href="/server/"] .card-image')

    expect(dakotaImage.attributes('style')).not.toContain('background-size')
    expect(serverImage.attributes('style')).toContain('background-size: auto 156.8%')
  })

  it('does not display packages absent from the image SBOM or unverified sources', async () => {
    const wrapper = await mountPicker()
    await flushPromises()
    const bluefin = wrapper.get(`a.card-box[href="${DOWNLOADS_PAGE_URL}"]`)
    const labels = bluefin.findAll('.version-label').map(label => label.text())

    for (const absent of [
      'Freedesktop SDK',
      'Homebrew',
      'OGC Kernel',
      'Base OS'
    ]) {
      expect(labels).not.toContain(absent)
    }
    expect(wrapper.text()).not.toContain('4593.2.1')
    expect(wrapper.text()).not.toContain('6.12.87')
    expect(wrapper.text()).not.toContain('8.2.0')
  })
})
