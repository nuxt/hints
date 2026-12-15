<script setup lang="ts">
import type { HydrationMismatchPayload, LocalHydrationMismatch } from '../../src/runtime/hydration/types'
import type { HtmlValidateSharedState, HydrationSharedState, LazyLoadSharedState } from '../../src/runtime/core/rpc-types'
import { SHARED_STATE_KEYS } from '../../src/runtime/core/rpc-types'
import { useDevtoolsHost, useDevtoolsStatus, useHintsRpc, useHintsSharedState } from './composables/devtools'

const host = useDevtoolsHost()
const rpc = useHintsRpc()
const status = useDevtoolsStatus()
const connected = computed(() => Boolean(rpc.value && host.value))
const lost = computed(() => status.value === 'disconnected' || status.value === 'error' || status.value === 'unauthorized')

function reload() {
  window.location.reload()
}

const hydrationState = useHintsSharedState<HydrationSharedState>(SHARED_STATE_KEYS.hydration, { mismatches: [] })
const lazyLoadState = useHintsSharedState<LazyLoadSharedState>(SHARED_STATE_KEYS.lazyLoad, { hints: [] })
const htmlValidateState = useHintsSharedState<HtmlValidateSharedState>(SHARED_STATE_KEYS.htmlValidate, { reports: [] })

// the server list is the source of truth; the host payload adds the live component instance when the page holds one
const hydrationMismatches = computed<readonly (HydrationMismatchPayload | LocalHydrationMismatch)[]>(() => {
  const local = host.value?.nuxt?.payload?.__hints?.hydration ?? []
  return hydrationState.value.mismatches.map(mismatch => local.find(entry => entry.id === mismatch.id) ?? mismatch)
})
const lazyLoadHints = computed(() => lazyLoadState.value.hints)
const htmlValidateReports = computed(() => htmlValidateState.value.reports)

const nuxtApp = useNuxtApp()
nuxtApp.provide('hydrationMismatches', hydrationMismatches)
nuxtApp.provide('lazyLoadHints', lazyLoadHints)
nuxtApp.provide('htmlValidateReports', htmlValidateReports)
</script>

<template>
  <div>
    <div
      v-if="lost"
      class="n-panel-grids-center"
    >
      <div class="flex flex-col items-center gap-3 text-lg">
        <div class="i-carbon-plug text-4xl op50" />
        <span>Lost connection to the DevTools server ({{ status }})</span>
        <Button @click="reload">
          Reload
        </Button>
      </div>
    </div>
    <NuxtLayout v-else-if="connected">
      <NuxtPage />
    </NuxtLayout>
    <Loading v-else />
  </div>
</template>
