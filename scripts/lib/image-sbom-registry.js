/**
 * @typedef {{
 *   name: string,
 *   element?: string,
 *   type?: string,
 *   foundBy?: string,
 *   required: boolean
 * }} ImageSbomPackageRecord
 *
 * @typedef {{
 *   id: string,
 *   product: 'bluefin'|'dakota',
 *   required: boolean,
 *   pendingSbom?: boolean,
 *   requireSbomSignature?: boolean,
 *   image: string,
 *   certificateIdentityRegexp: string,
 *   certificateOidcIssuer: string,
 *   packages: Record<string, ImageSbomPackageRecord>
 * }} ImageSbomRecord
 */

function freezePackage(record) {
  return Object.freeze(record)
}

function freezeRecord(record) {
  const packages = Object.fromEntries(
    Object.entries(record.packages).map(([field, pkg]) => [
      field,
      freezePackage(Object.freeze({ ...pkg }))
    ]),
  )

  return Object.freeze({
    ...record,
    packages: Object.freeze(packages),
  })
}

function hasImageTagOrDigest(image) {
  return /@sha256:[a-f0-9]{64}$/i.test(image) || /:[^/@]+$/u.test(image)
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

/**
 * Validate the SBOM registry before any network access can occur.
 * @param {readonly ImageSbomRecord[]} records
 */
export function validateImageSbomRegistry(records) {
  assert(Array.isArray(records), 'image SBOM registry must be an array')

  const seenIds = new Set()

  for (const record of records) {
    assert(isRecord(record), 'image SBOM registry records must be objects')
    assert(typeof record.id === 'string' && record.id.trim() !== '', 'image registry record must define id')
    if (seenIds.has(record.id)) {
      throw new Error(`duplicate image registry id "${record.id}"`)
    }
    seenIds.add(record.id)

    assert(typeof record.product === 'string' && ['bluefin', 'dakota'].includes(record.product), `image registry id "${record.id}" must define product`)
    assert(typeof record.required === 'boolean', `image registry id "${record.id}" must define required`)
    assert(typeof record.image === 'string' && record.image.trim() !== '', `image registry id "${record.id}" must define image`)
    assert(hasImageTagOrDigest(record.image), `image registry id "${record.id}" must use a tagged image reference`)
    assert(typeof record.certificateIdentityRegexp === 'string' && record.certificateIdentityRegexp.trim() !== '', `image registry id "${record.id}" must define certificateIdentityRegexp`)
    assert(typeof record.certificateOidcIssuer === 'string' && record.certificateOidcIssuer.trim() !== '', `image registry id "${record.id}" must define certificateOidcIssuer`)
    assert(isRecord(record.packages), `image registry id "${record.id}" must define packages`)
    if (record.pendingSbom !== undefined) {
      assert(typeof record.pendingSbom === 'boolean', `image registry id "${record.id}" must define pendingSbom as a boolean`)
    }
    if (record.requireSbomSignature !== undefined) {
      assert(typeof record.requireSbomSignature === 'boolean', `image registry id "${record.id}" must define requireSbomSignature as a boolean`)
    }

    if (Object.keys(record.packages).length === 0) {
      assert(record.pendingSbom === true, `image registry id "${record.id}" must define packages unless pendingSbom is true`)
      continue
    }

    for (const [field, packageRecord] of Object.entries(record.packages)) {
      assert(isRecord(packageRecord), `image registry id "${record.id}" package "${field}" must be an object`)
      assert(typeof packageRecord.name === 'string' && packageRecord.name.trim() !== '', `image registry id "${record.id}" package "${field}" must define name`)
      assert(typeof packageRecord.required === 'boolean', `image registry id "${record.id}" package "${field}" must define required as a boolean`)
      if (packageRecord.element !== undefined) {
        assert(typeof packageRecord.element === 'string' && packageRecord.element.trim() !== '', `image registry id "${record.id}" package "${field}" must define element as a string`)
      }
      if (packageRecord.type !== undefined) {
        assert(typeof packageRecord.type === 'string' && packageRecord.type.trim() !== '', `image registry id "${record.id}" package "${field}" must define type as a string`)
      }
      if (packageRecord.foundBy !== undefined) {
        assert(typeof packageRecord.foundBy === 'string' && packageRecord.foundBy.trim() !== '', `image registry id "${record.id}" package "${field}" must define foundBy as a string`)
      }
    }
  }
}

export const IMAGE_SBOM_REGISTRY = Object.freeze([
  freezeRecord({
    id: 'bluefin-stable',
    product: 'bluefin',
    required: true,
    image: 'ghcr.io/ublue-os/bluefin:stable',
    certificateIdentityRegexp: '^https://github.com/ublue-os/bluefin/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    packages: {
      base: { name: 'kernel-core', type: 'rpm', required: true },
      kernel: { name: 'kernel-core', type: 'rpm', required: true },
      gnome: { name: 'gnome-shell', type: 'rpm', required: true },
      // The ELF cataloger reports builds from both the live rootfs and
      // objects retained in the OSTree repository, and cannot distinguish
      // them. The RPM database is the authority on what is installed, so
      // mesa-dri-drivers from rpm-db-cataloger is used as the representative
      // of the installed Mesa source build regardless of which ELF version
      // is higher.
      mesa: {
        name: 'mesa-dri-drivers',
        type: 'rpm',
        foundBy: 'rpm-db-cataloger',
        required: false
      },
      // Same OSTree-retained-object ambiguity as mesa above: the ELF
      // cataloger reports systemd from both the live rootfs and older
      // objects retained in the OSTree repository, at distinct versions.
      // The RPM database is the authority on what is installed.
      systemd: {
        name: 'systemd',
        type: 'rpm',
        foundBy: 'rpm-db-cataloger',
        required: false
      },
      // The RPM database is the shipped-package authority; the ELF binary
      // cataloger reports the same build without its epoch, which reads as an
      // ambiguity. The projection strips the epoch for display.
      podman: {
        name: 'podman',
        type: 'rpm',
        foundBy: 'rpm-db-cataloger',
        required: false
      },
      pipewire: { name: 'pipewire', required: false },
      flatpak: { name: 'flatpak', required: false },
    },
  }),
  freezeRecord({
    id: 'bluefin-stable-nvidia',
    product: 'bluefin',
    required: false,
    image: 'ghcr.io/ublue-os/bluefin-nvidia-open:stable',
    certificateIdentityRegexp: '^https://github.com/ublue-os/bluefin/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    packages: {
      nvidia: { name: 'nvidia-driver', required: true },
    },
  }),
  freezeRecord({
    id: 'bluefin-lts',
    product: 'bluefin',
    required: true,
    pendingSbom: true,
    image: 'ghcr.io/projectbluefin/bluefin-lts:stable',
    certificateIdentityRegexp: '^https://github.com/projectbluefin/bluefin-lts/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    packages: {},
  }),
  freezeRecord({
    id: 'bluefin-lts-hwe',
    product: 'bluefin',
    required: false,
    pendingSbom: true,
    image: 'ghcr.io/projectbluefin/bluefin-lts-hwe:stable',
    certificateIdentityRegexp: '^https://github.com/projectbluefin/bluefin-lts/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    packages: {},
  }),
  freezeRecord({
    id: 'bluefin-lts-nvidia',
    product: 'bluefin',
    required: false,
    pendingSbom: true,
    image: 'ghcr.io/projectbluefin/bluefin-lts-nvidia:stable',
    certificateIdentityRegexp: '^https://github.com/projectbluefin/bluefin-lts/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    packages: {},
  }),
  freezeRecord({
    id: 'dakota',
    product: 'dakota',
    required: true,
    image: 'ghcr.io/projectbluefin/dakota:stable',
    certificateIdentityRegexp: '^https://github.com/projectbluefin/dakota/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    // The dakota publisher already signs its SPDX referrers, so an unsigned
    // one is a downgrade, not a transition state.
    requireSbomSignature: true,
    packages: {
      // Reviewed against the published SPDX (sha256:b70ac4f2…) for image
      // sha256:ddab2e2d…: `linux` also appears as bootstrap headers (6.18.x)
      // and the bpf component (7.2.2); the booted kernel is core/linux-fdsdk.bst.
      kernel: { name: 'linux', element: 'core/linux-fdsdk.bst', required: true },
      gnome: { name: 'gnome-shell', required: true },
      // dakota#1687 (2d69f9ec) pointed elements/core/mesa-default.bst at
      // freedesktop-sdk's extensions/mesa/mesa-extra.bst (both mesa.bst and
      // mesa-extra.bst still exist upstream), so the published SPDX carries
      // `mesa` only under mesa-extra.bst and the pin must track that element
      // or mesa reads as missing-required.
      mesa: { name: 'mesa', element: 'freedesktop-sdk.bst:extensions/mesa/mesa-extra.bst', required: true },
      systemd: { name: 'systemd', element: 'gnome-build-meta.bst:core-deps/systemd-base.bst', required: false },
      podman: { name: 'podman', required: false },
      pipewire: { name: 'pipewire', required: false },
      // Reviewed against the published SPDX (sha256:eea07092…) for image
      // sha256:5ff420cf…: `flatpak` 1.18.6 also appears under
      // freedesktop-sdk's components/flatpak-minimal.bst, which only
      // xdg-desktop-portal-base depends on. The flatpak the system ships, and
      // that xdg-desktop-portal, malcontent and flatpak-builder depend on, is
      // gnome-build-meta's core-deps/flatpak.bst.
      flatpak: { name: 'flatpak', element: 'gnome-build-meta.bst:core-deps/flatpak.bst', required: false },
      bootc: { name: 'bootc', required: false },
      // Listed in the docs release package strip. `tailscale` also appears as
      // tailscale-setup.bst (a container digest), so pin the versioned element.
      tailscale: { name: 'tailscale', element: 'bluefin/tailscale.bst', required: false },
    },
  }),
  freezeRecord({
    id: 'dakota-nvidia',
    product: 'dakota',
    required: false,
    // Both dakota and its variants publish `testing`/`stable`.
    image: 'ghcr.io/projectbluefin/dakota-nvidia:stable',
    certificateIdentityRegexp: '^https://github.com/projectbluefin/dakota/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    // The dakota publisher already signs its SPDX referrers, so an unsigned
    // one is a downgrade, not a transition state.
    requireSbomSignature: true,
    packages: {
      // Mapping reviewed against the published BuildStream SPDX
      // (sha256:6162d4e8…) for image sha256:a677569e…: `NVIDIA-Linux-x86`
      // appears exactly once, under `bluefin-nvidia/nvidia-drivers.bst`. The
      // neighbouring `nvidia-drivers`, `nvidia-container-toolkit`, and
      // `nvidia-vaapi-driver` packages carry different names, so no element
      // pin is needed to disambiguate.
      nvidia: { name: 'NVIDIA-Linux-x86', required: true },
    },
  }),
  freezeRecord({
    id: 'dakota-gaming',
    product: 'dakota',
    required: false,
    pendingSbom: true,
    image: 'ghcr.io/projectbluefin/dakota-gaming:stable',
    certificateIdentityRegexp: '^https://github.com/projectbluefin/dakota/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    // The dakota publisher already signs its SPDX referrers, so an unsigned
    // one is a downgrade, not a transition state.
    requireSbomSignature: true,
    packages: {},
  }),
  freezeRecord({
    id: 'dakota-nvidia-gaming',
    product: 'dakota',
    required: false,
    pendingSbom: true,
    image: 'ghcr.io/projectbluefin/dakota-nvidia-gaming:stable',
    certificateIdentityRegexp: '^https://github.com/projectbluefin/dakota/.github/workflows/[^@]+@refs/.+$',
    certificateOidcIssuer: 'https://token.actions.githubusercontent.com',
    // The dakota publisher already signs its SPDX referrers, so an unsigned
    // one is a downgrade, not a transition state.
    requireSbomSignature: true,
    packages: {},
  }),
])

validateImageSbomRegistry(IMAGE_SBOM_REGISTRY)
