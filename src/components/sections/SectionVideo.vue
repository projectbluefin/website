<script setup lang="ts">
import type { MessageSchema } from '../../locales/schema'

import { useI18n } from 'vue-i18n'
import { renderMarkdown } from '../../utils/markdown'

const { t } = useI18n<MessageSchema>({
  useScope: 'global'
})
</script>

<template>
  <section id="scene-video" class="section-wrap">
    <div class="container moderate">
      <div class="video-wrapper">
        <iframe
          width="560"
          height="315"
          :src="t('Video.Url')"
          srcdoc="<style>*{padding:0;margin:0;overflow:hidden}html,body{height:100%}img,span{position:absolute;width:100%;top:0;bottom:0;margin:auto}span{height:1.5em;text-align:center;font:48px/1.5 sans-serif;color:white;text-shadow:0 0 0.5em black}</style><a href=https://www.youtube.com/embed/-hRI3Kb2Qic?autoplay=1><img src=https://img.youtube.com/vi/-hRI3Kb2Qic/hqdefault.jpg alt=\'Bluefin Linux introduction\'><span>▶</span></a>"
          frameborder="0"
          :title="t('Video.Title')"
          allowfullscreen
        />,
      </div>
    </div>

    <div class="container moderate">
      <div class="content" v-html="renderMarkdown(t('Video.Text.Passion'))" />
      <div class="content" v-html="renderMarkdown(t('Video.Text.StateOfTheArt'))" />
    </div>
  </section>
</template>
