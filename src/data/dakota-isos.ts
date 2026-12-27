export interface DakotaIso {
  label: string
  filename: string
}

/**
 * Dakota installer downloads, served from https://projectbluefin.dev/<filename>.
 *
 * The stable name is refreshed in place on each release. Do not link a named
 * Alpha here: those files are retired and return 404.
 *
 * Kept in the bundle rather than in public/dakota-versions.json: that file is
 * regenerated on each release and reaches deploys through the live-data
 * Actions cache, which restores the previous run's copy over the checkout. An
 * ISO bump committed there would ship the old filename until the next release
 * refresh.
 */
export const DAKOTA_ISOS: readonly DakotaIso[] = [
  { label: 'Download ISO', filename: 'bluefin-stable-x86_64.iso' },
]
