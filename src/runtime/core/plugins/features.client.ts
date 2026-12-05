import { defineNuxtPlugin } from '#imports'
import type { ObjectPlugin, Plugin } from 'nuxt/app'
// @ts-expect-error virtual file
import { features } from '#shared/hints-config'

const plugin: Plugin & ObjectPlugin = defineNuxtPlugin({
  name: 'hints:features',
  setup(nuxtApp) {
    Object.defineProperty(nuxtApp, 'hints', {
      get() {
        return Object.freeze({
          config: {
            features,
          },
        })
      },
    })
  },
})

export default plugin
