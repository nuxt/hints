/**
 * Agent surface of Nuxt Hints on the Nuxt DevTools MCP route (`/__devtools/__mcp`):
 * each feature keeps the RPC functions it registers in its own `mcp` folder.
 */
import { clearHydrationMismatchesTool, getHydrationMismatchesTool } from '../../hydration/mcp'
import { clearLazyLoadHintTool, getLazyLoadHintsTool } from '../../lazy-load/mcp'
import { clearHtmlValidateReportTool, getHtmlValidateReportsTool } from '../../html-validate/mcp'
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
