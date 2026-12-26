#!/usr/bin/env node
/**
 * Bluefin Server attested SPDX version updater.
 *
 * Downloads the latest `projectbluefin/server` GitHub release SPDX asset,
 * verifies its SLSA provenance via `gh attestation verify`, and atomically writes
 * `public/server-versions.json`.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { normalizeVersion } from './lib/spdx-version-extractor.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const SERVER_REPO = 'projectbluefin/server'
const DEFAULT_FDSDK = '26.08'

// Server boots its own LTS kernel by default and also ships the freedesktop-sdk
// kernel as the opt-in mainline one. Releases from before the LTS kernel list
// only the freedesktop-sdk entry.
const LTS_KERNEL_ID = 'SPDXRef-bluefin-server-kernel-linux-lts-0'
const FDSDK_KERNEL_ID = 'SPDXRef-freedesktop-sdk-components-linux-0'

const NVIDIA_ID = /^SPDXRef-bluefin-server-nvidia-nvidia-open-(\d+)-0$/
const nvidiaBranch = pkg => Number(NVIDIA_ID.exec(pkg.SPDXID)[1])

// [field, predicate, compare]: when several packages match, the optional
// compare function sorts the one to show first.
const REQUIRED_SELECTORS = [
  [
    'kernel',
    pkg => pkg.SPDXID === LTS_KERNEL_ID || pkg.SPDXID === FDSDK_KERNEL_ID,
    (a, b) => Number(b.SPDXID === LTS_KERNEL_ID) - Number(a.SPDXID === LTS_KERNEL_ID)
  ],
  [
    'systemd',
    pkg => pkg.SPDXID === 'SPDXRef-freedesktop-sdk-components-_private-systemd-base-0'
  ],
  [
    'ignition',
    pkg => pkg.SPDXID === 'SPDXRef-bluefin-server-ignition-ignition-0'
  ],
  [
    'k0s',
    pkg => pkg.SPDXID === 'SPDXRef-bluefin-server-k0s-k0s-bin-0'
  ],
  [
    'kubeadm',
    pkg => pkg.SPDXID === 'SPDXRef-bluefin-server-kubeadm-kubeadm-bin-1'
  ],
  [
    'containerd',
    pkg => pkg.SPDXID === 'SPDXRef-bluefin-server-kubeadm-kubeadm-bin-4'
  ],
  [
    'zfs',
    pkg => pkg.SPDXID === 'SPDXRef-bluefin-server-zfs-openzfs-0'
  ],
  [
    'nvidia',
    pkg => NVIDIA_ID.test(pkg.SPDXID ?? ''),
    (a, b) => nvidiaBranch(b) - nvidiaBranch(a)
  ],
]

/**
 * Extract normalized Bluefin Server component versions from an SPDX document.
 *
 * @param {{ packages?: Array<{ SPDXID?: string, versionInfo?: string, version?: string }> }} spdx - Parsed SPDX document.
 * @param {{ fallbackFdsdk?: string }} [options] - Fallback FSDK branch when SPDX lacks `SPDXRef-freedesktop-sdk.bst-0`.
 * @returns {{ fdsdk: string, kernel: string, systemd: string, ignition: string, k0s: string, kubeadm: string, containerd: string, zfs: string, nvidia: string }} Normalized package versions.
 */
export function extractServerVersionsFromSpdx(spdx, { fallbackFdsdk = DEFAULT_FDSDK } = {}) {
  const packages = spdx?.packages ?? []
  const result = {}

  for (const [field, predicate, compare = () => 0] of REQUIRED_SELECTORS) {
    const [match] = packages.filter(predicate).sort(compare)
    const normalized = normalizeVersion(match?.versionInfo ?? match?.version)
    if (!normalized) {
      throw new Error(`Missing or unreadable Bluefin Server SPDX package for "${field}"`)
    }
    result[field] = normalized
  }

  const fdsdkPkg = packages.find(pkg => pkg.SPDXID === 'SPDXRef-freedesktop-sdk.bst-0')
  const fdsdk = normalizeVersion(fdsdkPkg?.versionInfo ?? fdsdkPkg?.version) ?? fallbackFdsdk

  return {
    fdsdk,
    kernel: result.kernel,
    systemd: result.systemd,
    ignition: result.ignition,
    k0s: result.k0s,
    kubeadm: result.kubeadm,
    containerd: result.containerd,
    zfs: result.zfs,
    nvidia: result.nvidia,
  }
}

/**
 * Fetch the latest attested Bluefin Server SPDX and write `public/server-versions.json`.
 *
 * @returns {{ checkedAt: string, status: 'verified', release: string, packages: ReturnType<typeof extractServerVersionsFromSpdx> }} Written payload.
 */
export function updateServerVersions() {
  const tag = execFileSync(
    'gh',
    [
      'release',
      'view',
      '-R',
      SERVER_REPO,
      '--json',
      'tagName',
      '-q',
      '.tagName'
    ],
    { encoding: 'utf8' },
  ).trim()
  if (!tag) {
    throw new Error(`Could not resolve latest release tag for ${SERVER_REPO}`)
  }

  const assetName = `bluefin-server_${tag.replace(/^v/, '')}.spdx.json`
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'server-sbom-'))
  try {
    execFileSync(
      'gh',
      [
        'release',
        'download',
        tag,
        '-R',
        SERVER_REPO,
        '-p',
        assetName,
        '-D',
        tmpDir,
        '--clobber'
      ],
      { stdio: 'inherit' },
    )
    const spdxPath = path.join(tmpDir, assetName)
    execFileSync(
      'gh',
      [
        'attestation',
        'verify',
        spdxPath,
        '-R',
        SERVER_REPO
      ],
      { stdio: 'inherit' },
    )

    const spdx = JSON.parse(fs.readFileSync(spdxPath, 'utf8'))
    const packages = extractServerVersionsFromSpdx(spdx)
    const payload = {
      checkedAt: new Date().toISOString(),
      status: 'verified',
      release: tag,
      packages,
    }

    const outPath = path.join(projectRoot, 'public', 'server-versions.json')
    const stagingDir = fs.mkdtempSync(path.join(projectRoot, 'public', '.server-versions-'))
    try {
      const stagedFile = path.join(stagingDir, 'server-versions.json')
      fs.writeFileSync(stagedFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
      fs.renameSync(stagedFile, outPath)
    }
    finally {
      fs.rmSync(stagingDir, { recursive: true, force: true })
    }

    return payload
  }
  finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const written = updateServerVersions()
  console.info(`Updated public/server-versions.json from ${written.release}`)
}
