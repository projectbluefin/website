# Image version pipeline

## Registry ownership

The image version registry lives in `scripts/lib/image-sbom-registry.js`
(`scripts/lib/image-version-audit.js` is the orchestrator that consumes it).
Each entry declares an OCI image reference, required and optional SPDX package
names, and the `product` it belongs to (`bluefin` or `dakota`). To add a field:

1. Add a `packages` entry to the relevant record in the registry.
2. Mark it `required: true` if its absence should remove the product from display.
3. If the package name resolves to more than one version, add an `element`
   (BuildStream) or `type`/`foundBy` (Syft) selector and pin the fixture
   evidence in `scripts/tests/image-sbom-registry.test.ts`.
4. Run `npm run update:image-versions` to regenerate outputs.

BuildStream SBOMs can contain the same package name in several elements.
Name-only lookup is ambiguous when accepted versions differ and must publish
nothing. Add an `element` selector instead of choosing the highest version.

## SBOM sources

| Product | Registry | Image / Tag |
|---|---|---|
| Bluefin stable | `ghcr.io/ublue-os/bluefin` | Cosign-verified, SPDX referrer (`:stable`) |
| Bluefin stable NVIDIA | `ghcr.io/ublue-os/bluefin-nvidia-open` | Cosign-verified, SPDX referrer (`:stable`) |
| Dakota | `ghcr.io/projectbluefin/dakota` | Cosign-verified, SPDX referrer (`:stable`, kernel element `core/linux-fdsdk.bst`) |
| Dakota NVIDIA | `ghcr.io/projectbluefin/dakota-nvidia` | Cosign-verified, SPDX referrer (`:stable`) |

## Fail-closed behavior

If an image's SPDX referrer is missing or cosign verification fails, the image
is recorded as `status: "unavailable"` in the audit. Unavailable evidence
removes the corresponding website claims — no version is displayed for that
product variant. The pipeline never falls back to documentation, source trees,
or cached values.

An image whose required fields all resolved but whose *optional* fields did not
is `status: "degraded"`: its verified values are still published, the
unresolved fields are omitted, and an issue is opened. Ambiguity counts as
failure at both levels — a required ambiguous field makes the image
unavailable, an optional one degrades it.

A record with `pendingSbom: true` or an empty `packages` map stays
`unavailable` with `errorCode: "pending-mapping"` even after the image starts
publishing an SBOM. Publication is not a mapping; someone has to review which
package names map to which website fields.

`public/dakota-versions.json` keeps `packages.baseline` as static hardware
metadata, preserved by `update:image-versions`. ISO downloads are not in that
file: deploys restore it from the live-data cache, which would ship a stale
filename. `DAKOTA_ISOS` in `src/data/dakota-isos.ts` links the stable installer
(`bluefin-stable-x86_64.iso`), whose filename does not change between releases;
retired Alpha filenames return 404. If gaming-image evidence is unavailable, do not
infer OGC Kernel from the NVIDIA driver or a source tree.

Bluefin Server versions are refreshed automatically by `npm run update:server-versions`
(`scripts/update-server-versions.js`) in `.github/workflows/update-content.yml`,
which downloads the latest `projectbluefin/server` release SPDX asset, verifies
its SLSA provenance via `gh attestation verify`, and writes `public/server-versions.json`
(persisted alongside `public/dakota-versions.json` in the `website-live-data-*`
Actions cache). `SectionPicker.vue` and `ServerVersion.vue` read `public/server-versions.json`
at runtime via `getServerVersions()` and fall back to `SERVER_VERSIONS` in
`src/data/server-versions.ts` when that file is unavailable or its `status` is
not `verified`. `src/components/server/ServerVersion.vue` also hardcodes the
fallback release number in `FALLBACK_RELEASE` (the release tag without its
leading `v`, i.e., `${tag#v}`) and displays it whenever live data is not
`verified` or lacks a `release` value. When refreshing the fallback versions,
update both `SERVER_VERSIONS` in `src/data/server-versions.ts` and
`FALLBACK_RELEASE` in `src/components/server/ServerVersion.vue` (following
`docs/skills/design-gate/SKILL.md` for the component edit) so the Server page
does not show new component versions under an older release number. Never
substitute Flatcar or another product's data.

```bash
tag=$(gh release view -R projectbluefin/server --json tagName -q .tagName)
gh release download "$tag" -R projectbluefin/server -p "bluefin-server_${tag#v}.spdx.json" -D /var/tmp/website-agent --clobber
jq -r '.packages[] | select(.SPDXID|test("kernel-linux-lts-0|components-linux-0|systemd-base-0|ignition-ignition-0|k0s-bin-0|kubeadm-bin-1|kubeadm-bin-4|openzfs-0|nvidia-open-[0-9]+-0")) | "\(.SPDXID)\t\(.versionInfo)"' "/var/tmp/website-agent/bluefin-server_${tag#v}.spdx.json"
```

Name-only `linux` lookup in the Server SPDX is ambiguous: bootstrap headers
also carry a `linux` package. Use the `kernel-linux-lts-0` SPDXID, the kernel
Server boots by default. `components-linux-0` is the opt-in mainline kernel; use
it only for older releases that have no LTS entry. When several `nvidia-open-*`
branches are listed, use the highest.

## Commands

```bash
npm run check:image-sboms       # Manual, read-only live verification (exits nonzero on missing evidence)
npm run update:image-versions   # Regenerate public/*-versions.json and stream-versions.yml
```

The live smoke test runs in the release-paced `Update Live Data` workflow
(`.github/workflows/update-content.yml`) on `dakota-release` or
`server-release` repository dispatches or manual `workflow_dispatch`. It runs
`update:image-versions`
against the live registry and files deduplicated issues. A registry or
signature regression may wait until the next Dakota or Server release to be
reported.
`check:image-sboms` is the manual, read-only form of the same verification: it
writes no file and triggers no deployment, so run it locally between releases
when you need a current check.

## Rule

**Unavailable image evidence removes website claims.** A product whose SBOM
cannot be verified does not display version data. This is intentional — showing
unverifiable versions is worse than showing nothing.
