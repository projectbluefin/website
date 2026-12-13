import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

// Drives the real CLI entry point (`npm run update:server-versions`, as
// update-content.yml runs it) from a scratch copy, so `public/` resolves
// inside the scratch tree and the committed JSON is never touched. A stub
// `gh` placed first on PATH stands in for the release and attestation calls,
// so no network is used.

const __dirname = dirname(fileURLToPath(import.meta.url))
const scriptsDir = join(__dirname, '..')

const PREVIOUS = '{"status":"verified","release":"v-previous"}\n'

const SPDX = {
  packages: [
    { SPDXID: 'SPDXRef-freedesktop-sdk-components-linux-0', versionInfo: '7.2.11' },
    { SPDXID: 'SPDXRef-freedesktop-sdk-components-_private-systemd-base-0', versionInfo: '261.4' },
    { SPDXID: 'SPDXRef-bluefin-server-ignition-ignition-0', versionInfo: '2.27.0' },
    { SPDXID: 'SPDXRef-bluefin-server-k0s-k0s-bin-0', versionInfo: '1.36.6' },
    { SPDXID: 'SPDXRef-bluefin-server-kubeadm-kubeadm-bin-1', versionInfo: '1.35.11' },
    { SPDXID: 'SPDXRef-bluefin-server-kubeadm-kubeadm-bin-4', versionInfo: '2.1.9' },
    { SPDXID: 'SPDXRef-bluefin-server-zfs-openzfs-0', versionInfo: '2.4.4' },
    { SPDXID: 'SPDXRef-bluefin-server-nvidia-nvidia-open-595-0', versionInfo: '595.112.13' },
  ],
}

// Logs each call's first two arguments, then plays the release/attestation
// role the test asked for through STUB_* variables.
const GH_STUB = `#!/bin/sh
echo "$1 $2" >> "$STUB_GH_LOG"
case "$1 $2" in
  "release view")
    printf '%s\\n' "$STUB_TAG"
    ;;
  "release download")
    dest=""
    while [ $# -gt 0 ]; do
      if [ "$1" = "-D" ]; then dest="$2"; fi
      shift
    done
    cp "$STUB_SPDX" "$dest/bluefin-server_\${STUB_TAG#v}.spdx.json"
    ;;
  "attestation verify")
    exit "$STUB_VERIFY_STATUS"
    ;;
  *)
    exit 99
    ;;
esac
`

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

interface Run {
  status: number | null
  stderr: string
  calls: string[]
  output: string
  publicEntries: string[]
}

function runMain({ tag = 'v26.12.9999', verifyStatus = 0, spdx = SPDX as unknown } = {}): Run {
  const root = mkdtempSync(join(tmpdir(), 'server-versions-'))
  roots.push(root)
  mkdirSync(join(root, 'scripts', 'lib'), { recursive: true })
  copyFileSync(join(scriptsDir, 'update-server-versions.js'), join(root, 'scripts', 'update-server-versions.js'))
  copyFileSync(join(scriptsDir, 'lib', 'spdx-version-extractor.js'), join(root, 'scripts', 'lib', 'spdx-version-extractor.js'))
  const outPath = join(root, 'public', 'server-versions.json')
  mkdirSync(dirname(outPath))
  writeFileSync(outPath, PREVIOUS)

  const bin = join(root, 'bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'gh'), GH_STUB)
  chmodSync(join(bin, 'gh'), 0o755)
  const spdxPath = join(root, 'fixture.spdx.json')
  writeFileSync(spdxPath, JSON.stringify(spdx))
  const log = join(root, 'gh.log')
  writeFileSync(log, '')

  const result = spawnSync(process.execPath, ['scripts/update-server-versions.js'], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}${delimiter}${process.env.PATH ?? ''}`,
      STUB_GH_LOG: log,
      STUB_TAG: tag,
      STUB_SPDX: spdxPath,
      STUB_VERIFY_STATUS: String(verifyStatus),
    },
  })

  return {
    status: result.status,
    stderr: result.stderr,
    calls: readFileSync(log, 'utf8').split('\n').filter(Boolean),
    output: readFileSync(outPath, 'utf8'),
    publicEntries: readdirSync(dirname(outPath)),
  }
}

describe.skipIf(process.platform === 'win32')('update-server-versions CLI', () => {
  it('writes verified versions only after the attestation check passes', () => {
    const run = runMain()

    expect(run.status).toBe(0)
    expect(run.calls).toEqual(['release view', 'release download', 'attestation verify'])
    const payload = JSON.parse(run.output)
    expect(payload).toMatchObject({
      status: 'verified',
      release: 'v26.12.9999',
      packages: { fdsdk: '26.08', kernel: '7.2.11', nvidia: '595.112.13' },
    })
    expect(Number.isNaN(Date.parse(payload.checkedAt))).toBe(false)
    // The atomic-write staging directory is removed again.
    expect(run.publicEntries).toEqual(['server-versions.json'])
  })

  it('keeps the previous file when the attestation check fails', () => {
    const run = runMain({ verifyStatus: 1 })

    expect(run.status).not.toBe(0)
    expect(run.calls).toEqual(['release view', 'release download', 'attestation verify'])
    expect(run.output).toBe(PREVIOUS)
    expect(run.publicEntries).toEqual(['server-versions.json'])
  })

  it('keeps the previous file and downloads nothing when no release tag resolves', () => {
    const run = runMain({ tag: '' })

    expect(run.status).not.toBe(0)
    expect(run.stderr).toMatch(/Could not resolve latest release tag/)
    expect(run.calls).toEqual(['release view'])
    expect(run.output).toBe(PREVIOUS)
  })

  it('keeps the previous file when the verified SBOM lacks a required package', () => {
    const run = runMain({
      spdx: {
        packages: SPDX.packages.slice(1)
      }
    })

    expect(run.status).not.toBe(0)
    expect(run.stderr).toMatch(/kernel/)
    expect(run.output).toBe(PREVIOUS)
    expect(run.publicEntries).toEqual(['server-versions.json'])
  })
})
