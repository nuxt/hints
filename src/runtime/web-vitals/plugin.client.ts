import { defineNuxtPlugin, useNuxtApp } from '#imports'
import { onINP, onLCP, onCLS } from 'web-vitals/attribution'
import { defu } from 'defu'
import { shallowRef } from 'vue'
import { isImageElement, logger, reportLcpMetric } from './utils'
import { getFeatureOptions } from '../core/features'

declare global {
  interface PerformanceEntry {
    element?: HTMLElement
    sources?: {
      node: HTMLElement
      currentRect: DOMRect
      previousRect: DOMRect
    }[]
    value?: number
  }
}

export default defineNuxtPlugin({
  name: 'nuxt-hints:performance',
  setup() {
    const nuxtApp = useNuxtApp()
    const opts = getFeatureOptions('webVitals') ?? {}
    const trackedMetrics = opts.trackedMetrics ?? ['LCP', 'INP', 'CLS']
    const ignoreDomains = opts.ignoreDomains ?? []
    // The client entry runs after parsing, so images present now came from the initial HTML.
    const imagesInInitialHtml = new WeakSet<Element>()
    for (const image of Array.from(document.images)) {
      imagesInInitialHtml.add(image)
    }

    nuxtApp.payload.__hints = defu(nuxtApp.payload.__hints, {
      webvitals: {
        lcp: shallowRef([]),
        inp: shallowRef([]),
        cls: shallowRef([]),
      },
    })

    nuxtApp.hook('hints:webvitals:sync', (webvitals) => {
      webvitals.lcp.value = [...nuxtApp.payload.__hints.webvitals.lcp.value]
      webvitals.inp.value = [...nuxtApp.payload.__hints.webvitals.inp.value]
      webvitals.cls.value = [...nuxtApp.payload.__hints.webvitals.cls.value]
    })

    nuxtApp.hook('app:mounted', () => {
      if (trackedMetrics.includes('INP')) {
        onINP((metric) => {
          if (metric.rating === 'good') {
            return
          }
          logger.info(
            '[web-vitals] INP Metric: ',
            metric,
          )
          nuxtApp.payload.__hints.webvitals.inp.value.push(metric)
          nuxtApp.callHook('hints:webvitals:inp', metric)
        }, {
          reportAllChanges: true,
        })
      }

      if (trackedMetrics.includes('LCP')) {
        onLCP((metric) => {
          reportLcpMetric(metric, {
            ignoreDomains,
            imagesInInitialHtml,
            onMetric: () => {
              logger.info(
                `[web-vitals] LCP Metric: `,
                metric,
              )
              nuxtApp.payload.__hints.webvitals.lcp.value.push(metric)
              nuxtApp.callHook('hints:webvitals:lcp', metric)
            },
          })
        }, {
          reportAllChanges: true,
        })
      }

      if (trackedMetrics.includes('CLS')) {
        onCLS((metric) => {
          if (metric.rating === 'good') {
            return
          }
          logger.info(
            '[web-vitals] CLS Metric: ', metric,
          )
          nuxtApp.callHook(
            'hints:webvitals:cls',
            metric,
          )
          // Push the metric as-is; components will access entries[0] directly for element
          nuxtApp.payload.__hints.webvitals.cls.value.push(metric)

          for (const entry of metric.entries) {
            const performanceEntry = entry

            if (!performanceEntry.sources?.[0]) continue

            const sourceElement = performanceEntry.sources?.[0].node

            // Nuxt DevTools button causes small layout shift so we ignore it
            if (!sourceElement || sourceElement.parentElement?.className.includes('nuxt-devtools')) continue

            logger.info(
              '[performance] Potential CLS Element: ',
              sourceElement,
            )

            if ((performanceEntry.value ?? 0) > 0.1) {
              logger.warn(
                `[performance] CLS was ${performanceEntry.value}. Good result is below 0.1 \n\n Learn more: https://web.dev/articles/cls#what-is-a-good-cls-score`,
              )
            }

            if (
              isImageElement(sourceElement)
              && (!sourceElement.attributes.getNamedItem('height')
                || !sourceElement.attributes.getNamedItem('width'))
            ) {
              logger.warn(
                '[performance] Images should have `width` and `height` sizes set  \n\n Learn more: https://web.dev/optimize-cls/#images-without-dimensions \n\n Use: https://image.nuxt.com/usage/nuxt-img#width-height',
              )
            }
          }
        }, {
          reportAllChanges: true,
        })
      }
    })
  },
})
