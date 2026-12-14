/**
 * Agent surface of Nuxt Hints on the Nuxt DevTools MCP route (`/__devtools/__mcp`):
 * one file per feature, each with the RPC functions it registers.
 */
import { clearHydrationMismatchesTool, getHydrationMismatchesTool } from './hydration'
import { clearLazyLoadHintTool, getLazyLoadHintsTool } from './lazy-load'
import { clearHtmlValidateReportTool, getHtmlValidateReportsTool } from './html-validate'
import type { HintsRpcFunction } from './types'

export const HINTS_RPC_FUNCTIONS: HintsRpcFunction[] = [
  getHydrationMismatchesTool,
  clearHydrationMismatchesTool,
  getLazyLoadHintsTool,
  clearLazyLoadHintTool,
  getHtmlValidateReportsTool,
  clearHtmlValidateReportTool,
]

export { SUMMARY_ID, formatHintsSummary, registerHintsAgentSurface } from './summary'
export type { HintsSnapshot } from './summary'
export type { HintsRpcFunction } from './types'
