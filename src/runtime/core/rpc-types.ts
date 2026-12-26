import type { Immutable } from '@vitejs/devtools-kit/utils/shared-state'
import type { HydrationMismatchPayload } from '../hydration/types'
import type { ComponentLazyLoadData } from '../lazy-load/schema'
import type { HtmlValidateReport } from '../html-validate/types'

export interface HydrationSharedState {
  mismatches: HydrationMismatchPayload[]
}

export interface LazyLoadSharedState {
  hints: ComponentLazyLoadData[]
}

export interface HtmlValidateSharedState {
  reports: HtmlValidateReport[]
}

export interface HintsSharedStates {
  hydration: HydrationSharedState
  lazyLoad: LazyLoadSharedState
  htmlValidate: HtmlValidateSharedState
}

export interface HintsServerFunctions {
  getHydrationMismatches: () => Immutable<HydrationSharedState>
  clearHydrationMismatches: (ids: string[]) => { removed: number }
  getLazyLoadHints: () => Immutable<ComponentLazyLoadData[]>
  clearLazyLoadHint: (id: string) => { removed: number }
  getHtmlValidateReports: () => Immutable<HtmlValidateReport[]>
  clearHtmlValidateReport: (id: string) => { removed: number }
}

export const RPC_NAMESPACE = 'nuxt-hints'

export const SERVER_RPC_NAMES = {
  getHydrationMismatches: 'get-hydration-mismatches',
  clearHydrationMismatches: 'clear-hydration-mismatches',
  getLazyLoadHints: 'get-lazy-load-hints',
  clearLazyLoadHint: 'clear-lazy-load-hint',
  getHtmlValidateReports: 'get-html-validate-reports',
  clearHtmlValidateReport: 'clear-html-validate-report',
} as const satisfies Record<keyof HintsServerFunctions, string>

/** Bare shared-state keys, stored as `nuxt-hints:<key>` and exposed as `devframe://state/nuxt-hints:<key>`. */
export const SHARED_STATE_KEYS = {
  hydration: 'hydration-mismatches',
  lazyLoad: 'lazy-load-hints',
  htmlValidate: 'html-validate-reports',
} as const satisfies Record<keyof HintsSharedStates, string>

export type ServerRpcName = typeof SERVER_RPC_NAMES[keyof typeof SERVER_RPC_NAMES]
export type SharedStateKey = typeof SHARED_STATE_KEYS[keyof typeof SHARED_STATE_KEYS]
