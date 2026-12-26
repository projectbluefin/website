// Both Server cards use these fallback values when public/server-versions.json
// is unavailable or its status is not "verified". The values come from the
// attested projectbluefin/server v26.12.3412 SPDX asset.
// See docs/reference/image-version-pipeline.md for the refresh recipe.
export const SERVER_VERSIONS = {
  fdsdk: '26.08',
  kernel: '7.2.11',
  systemd: '261.4',
  ignition: '2.27.0',
  k0s: '1.36.6',
  kubeadm: '1.35.11',
  containerd: '2.1.9',
  zfs: '2.4.4',
  nvidia: '595.112.13',
} as const
