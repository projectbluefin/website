// Canonical Dakota package labels and orders, mirrored from the docs:
// - DAKOTA_MAJOR_ORDER: documentation ImageProductSection major cards
// - DAKOTA_DOCS_ORDER: documentation OsReleaseCard header chip order
export const DAKOTA_PACKAGE_LABELS: Record<string, string> = {
  'kernel': 'Kernel',
  'gnome': 'GNOME',
  'mesa': 'Mesa',
  'podman': 'Podman',
  'nvidia': 'NVIDIA',
  'bootc': 'bootc',
  'systemd': 'systemd',
  'pipewire': 'PipeWire',
  'flatpak': 'Flatpak',
  'tailscale': 'Tailscale',
}

export const DAKOTA_MAJOR_ORDER = [
  'kernel',
  'nvidia',
  'gnome',
  'mesa',
  'systemd',
  'bootc',
]

export const DAKOTA_DOCS_ORDER = [
  'kernel',
  'gnome',
  'mesa',
  'podman',
  'nvidia',
  'bootc',
  'systemd',
  'pipewire',
  'flatpak',
  'tailscale',
]

// Packages not shown as major rows, in docs strip order.
export const DAKOTA_CHIP_ORDER = DAKOTA_DOCS_ORDER.filter(
  key => !DAKOTA_MAJOR_ORDER.includes(key),
)
