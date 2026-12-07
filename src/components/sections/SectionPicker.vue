<script setup lang="ts">
import type { MessageSchema } from '../../locales/schema'
import { IconDownload } from '@iconify-prerendered/vue-mdi'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getDakotaVersions, getServerVersions } from '../../composables'
import { DAKOTA_ISOS } from '../../data/dakota-isos'
import { SERVER_VERSIONS } from '../../data/server-versions'
import { renderMarkdownInline } from '../../utils/markdown'

import ProductVersionCard from '../common/ProductVersionCard.vue'
import SceneVisibilityChecker from '../common/SceneVisibilityChecker.vue'

const { t } = useI18n<MessageSchema>({
  useScope: 'global'
})

const dakotaVersions = ref<Awaited<ReturnType<typeof getDakotaVersions>> | null>(null)
const serverVersions = ref<Awaited<ReturnType<typeof getServerVersions>> | null>(null)

// Labels mirror DakotaVersionChips.vue so every surface names a package the same way.
const PACKAGE_LABELS: Record<string, string> = {
  kernel: 'Kernel',
  gnome: 'GNOME',
  mesa: 'Mesa',
  systemd: 'systemd',
  bootc: 'bootc',
  nvidia: 'NVIDIA'
}

// Read from projectbluefin/dakota's elements/freedesktop-sdk.bst junction
// (freedesktop-sdk-26.08*) until buildstream-sbom emits freedesktop-sdk in the SPDX.
const DAKOTA_FSDK = '26.08'
const DAKOTA_ISO_BASE = 'https://projectbluefin.dev'

// Kernel/init first, then graphics, then desktop. Every key here must be
// resolvable from the image SBOM — see scripts/lib/image-sbom-registry.js.
const DAKOTA_KEYS = [
  'kernel',
  'systemd',
  'bootc',
  'mesa',
  'nvidia',
  'gnome'
]

async function loadVersions() {
  await Promise.allSettled([
    getDakotaVersions()
      .then((v) => {
        dakotaVersions.value = v
      })
      .catch((error) => {
        if (import.meta.env.DEV) {
          console.warn('[SectionPicker] failed to load Dakota versions', error)
        }
      }),
    getServerVersions()
      .then((v) => {
        serverVersions.value = v
      })
      .catch((error) => {
        if (import.meta.env.DEV) {
          console.warn('[SectionPicker] failed to load Server versions', error)
        }
      }),
  ])
}

function sortVersionRows(rows: { label: string, value: string }[]) {
  return [...rows].sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }))
}

const dakotaRows = computed(() => {
  const v = dakotaVersions.value
  if (!v?.packages || v.status !== 'verified') {
    return []
  }
  const packages = v.packages
  const fdsdk = packages['freedesktop-sdk'] ?? DAKOTA_FSDK
  return sortVersionRows([
    { label: 'Base OS', value: `FSDK ${fdsdk}` },
    ...DAKOTA_KEYS
      .filter(key => packages[key])
      .map(key => ({ label: PACKAGE_LABELS[key] ?? key, value: packages[key] }))
  ])
})

const serverRows = computed(() => {
  const pkgs = serverVersions.value?.status === 'verified'
    ? serverVersions.value.packages
    : SERVER_VERSIONS
  return sortVersionRows([
    { label: 'Base OS', value: `FSDK ${pkgs.fdsdk}` },
    { label: PACKAGE_LABELS.kernel, value: pkgs.kernel },
    { label: PACKAGE_LABELS.systemd, value: pkgs.systemd },
    { label: 'k0s', value: pkgs.k0s },
    { label: 'kubeadm', value: pkgs.kubeadm },
    { label: 'OpenZFS', value: pkgs.zfs },
    { label: PACKAGE_LABELS.nvidia, value: pkgs.nvidia }
  ])
})

const downloads = computed(() => [
  {
    title: t('TryBluefin.Wolves.Cards.Bluefin'),
    description: t('TryBluefin.Wolves.Cards.DakotaDescription'),
    href: `${DAKOTA_ISO_BASE}/${DAKOTA_ISOS[0].filename}`,
    releaseHref: `${DAKOTA_ISO_BASE}/${DAKOTA_ISOS[0].filename}`,
    downloadLabel: DAKOTA_ISOS[0].label,
    external: false,
    image: 'characters/dakota.webp',
    imageScale: undefined,
    ribbon: t('TryBluefin.Wolves.Cards.BetaRibbon'),
    versionRows: dakotaRows.value
  },
  {
    title: t('TryBluefin.Wolves.Cards.Server'),
    description: t('TryBluefin.Wolves.Cards.ServerDescription'),
    href: '/server/',
    releaseHref: 'https://github.com/projectbluefin/server/releases/latest',
    downloadLabel: t('TryBluefin.DownloadButton'),
    external: true,
    image: 'characters/alamosaurus.webp',
    // Compensate for transparent padding in alamosaurus.webp (3300x3000, visible height 1913).
    imageScale: 3000 / 1913,
    ribbon: t('TryBluefin.Wolves.Cards.BetaRibbon'),
    versionRows: serverRows.value
  }
])

onMounted(loadVersions)
</script>

<template>
  <section id="scene-picker" class="section-wrap">
    <div class="container">
      <div class="picker-header">
        <div class="picker-tag">
          <strong>{{ t("TryBluefin.Tag") }}</strong>
        </div>
        <h2>{{ t("TryBluefin.Title") }}</h2>
      </div>
      <div class="download-grid">
        <div
          v-for="download in downloads"
          :key="download.title"
          class="download-card-column"
        >
          <ProductVersionCard
            :title="download.title"
            :description="download.description"
            :image="download.image"
            :image-scale="download.imageScale"
            :href="download.href"
            :ribbon="download.ribbon"
            :version-rows="download.versionRows"
          />
          <a
            class="btn filled download-btn"
            :href="download.releaseHref"
            :target="download.external ? '_blank' : undefined"
            :rel="download.external ? 'noopener noreferrer' : undefined"
          >
            <IconDownload aria-hidden="true" />
            <span>{{ download.downloadLabel }}</span>
          </a>
        </div>
      </div>
      <p
        class="older-bluefin-note"
        v-html="renderMarkdownInline(t('TryBluefin.OlderNote'))"
      />
    </div>
    <SceneVisibilityChecker name="#scene-picker" />
  </section>
</template>

<style scoped lang="scss">
.download-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.5rem;
}

.download-card-column {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.download-btn {
  width: 100%;
  height: 48px;
  line-height: 1;
  border-radius: 10px;
  justify-content: center;
  gap: 0.6rem;
  font-size: 1.55rem;
  font-weight: 700;
  color: var(--color-text-light);
  background: linear-gradient(135deg, var(--color-blue) 0%, var(--color-blue-dark) 100%);
  border: 1px solid rgba(var(--color-blue-rgb), 0.7);
  box-shadow: 0 4px 14px rgba(66, 133, 244, 0.35);
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    filter 0.2s ease;

  &:hover,
  &:focus-visible {
    transform: translateY(-2px);
    filter: brightness(1.08);
    box-shadow: 0 8px 22px rgba(66, 133, 244, 0.45);
  }

  &:focus-visible {
    outline: 2px solid var(--color-blue-light);
    outline-offset: 3px;
  }

  &:active {
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .download-btn {
    transition: none;

    &:hover,
    &:focus-visible,
    &:active {
      transform: none;
    }
  }
}

.older-bluefin-note {
  margin-top: 2rem;

  :deep(a) {
    color: var(--color-blue-light);
    text-decoration: underline;
  }
}

@media (max-width: 956px) {
  .download-grid {
    grid-template-columns: 1fr;
  }
}
</style>
