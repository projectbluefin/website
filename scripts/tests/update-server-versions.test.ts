import { describe, expect, it } from 'vitest'
import { extractServerVersionsFromSpdx } from '../update-server-versions.js'

function makeSpdx(overrides: Array<{ SPDXID: string, versionInfo: string }> = [], omitIds: string[] = []) {
  const base = [
    { SPDXID: 'SPDXRef-freedesktop-sdk-components-linux-0', versionInfo: '7.2.11' },
    { SPDXID: 'SPDXRef-freedesktop-sdk-components-_private-systemd-base-0', versionInfo: '261.4' },
    { SPDXID: 'SPDXRef-bluefin-server-ignition-ignition-0', versionInfo: '2.27.0' },
    { SPDXID: 'SPDXRef-bluefin-server-k0s-k0s-bin-0', versionInfo: '1.36.6' },
    { SPDXID: 'SPDXRef-bluefin-server-kubeadm-kubeadm-bin-1', versionInfo: '1.35.11' },
    { SPDXID: 'SPDXRef-bluefin-server-kubeadm-kubeadm-bin-4', versionInfo: '2.1.9' },
    { SPDXID: 'SPDXRef-bluefin-server-zfs-openzfs-0', versionInfo: '2.4.4' },
    { SPDXID: 'SPDXRef-bluefin-server-nvidia-nvidia-open-595-0', versionInfo: '595.112.13' },
  ].filter(pkg => !omitIds.includes(pkg.SPDXID))

  return {
    packages: [
      ...base,
      ...overrides
    ],
  }
}

describe('extractServerVersionsFromSpdx', () => {
  it('extracts normalized Bluefin Server component versions and defaults fdsdk when absent', () => {
    const versions = extractServerVersionsFromSpdx(makeSpdx())

    expect(versions).toEqual({
      fdsdk: '26.08',
      kernel: '7.2.11',
      systemd: '261.4',
      ignition: '2.27.0',
      k0s: '1.36.6',
      kubeadm: '1.35.11',
      containerd: '2.1.9',
      zfs: '2.4.4',
      nvidia: '595.112.13',
    })
  })

  it('picks up future NVIDIA driver series and optional SPDXRef-freedesktop-sdk.bst-0', () => {
    const spdx = makeSpdx(
      [
        { SPDXID: 'SPDXRef-bluefin-server-nvidia-nvidia-open-615-0', versionInfo: '615.78.08' },
        { SPDXID: 'SPDXRef-freedesktop-sdk.bst-0', versionInfo: '26.08.3' },
      ],
      ['SPDXRef-bluefin-server-nvidia-nvidia-open-595-0'],
    )

    const versions = extractServerVersionsFromSpdx(spdx)

    expect(versions.nvidia).toBe('615.78.08')
    expect(versions.fdsdk).toBe('26.08.3')
  })

  it.each([
    ['listed first', false],
    ['listed last', true],
  ])('shows the default LTS kernel and newest NVIDIA branch when %s', (_position, last) => {
    const preferred = [
      { SPDXID: 'SPDXRef-bluefin-server-kernel-linux-lts-0', versionInfo: '7.3.11' },
      { SPDXID: 'SPDXRef-bluefin-server-nvidia-nvidia-open-620-0', versionInfo: '620.10.01' },
    ]
    const { packages } = makeSpdx()

    const ordered = last
      ? packages.concat(preferred)
      : preferred.concat(packages)
    const versions = extractServerVersionsFromSpdx({ packages: ordered })

    expect(versions.kernel).toBe('7.3.11')
    expect(versions.nvidia).toBe('620.10.01')
  })

  it('throws when a required SPDX package is missing', () => {
    const spdx = makeSpdx([], ['SPDXRef-freedesktop-sdk-components-linux-0'])

    expect(() => extractServerVersionsFromSpdx(spdx)).toThrow(/kernel/)
  })
})
