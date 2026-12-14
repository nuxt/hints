import type { ComputedRef } from 'vue'
import type { Immutable } from '@vitejs/devtools-kit/utils/shared-state'
import type { HydrationMismatchPayload, LocalHydrationMismatch } from '../../src/runtime/hydration/types'
import type { ComponentLazyLoadData } from '../../src/runtime/lazy-load/schema'
import type { HtmlValidateReport } from '../../src/runtime/html-validate/types'

declare module '#app' {
  interface NuxtApp {
    $hydrationMismatches: ComputedRef<readonly (HydrationMismatchPayload | LocalHydrationMismatch)[]>
    $lazyLoadHints: ComputedRef<Immutable<ComponentLazyLoadData[]>>
    $htmlValidateReports: ComputedRef<Immutable<HtmlValidateReport[]>>
  }
}

export {}
