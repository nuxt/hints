import { defineNuxtPlugin, useNuxtApp } from '#imports'
import type { ObjectPlugin, Plugin } from 'nuxt/app'
import { defu } from 'defu'

const plugin: Plugin & ObjectPlugin = defineNuxtPlugin({
  name: '@nuxt/hints:hydration',
  setup() {
    const nuxtApp = useNuxtApp()
    nuxtApp.payload.__hints = defu(nuxtApp.payload.__hints, {
      hydration: [],
    })
  },
})

export default plugin
