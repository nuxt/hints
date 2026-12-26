import { createSharedState } from '@vitejs/devtools-kit/utils/shared-state'
import type { Message } from 'html-validate'
import type { HtmlValidateReport } from './types'
import type { HtmlValidateSharedState } from '../core/rpc-types'
import { REPORT_TOKEN_HEADER, errorResponse, jsonResponse, readJsonBody } from '../core/server/types'
import { timingSafeEqual } from 'node:crypto'

let reportToken: string | undefined

const MAX_REPORT_ID_LENGTH = 200

export const htmlValidateState = createSharedState<HtmlValidateSharedState>({
  initialValue: { reports: [] },
  // a patch can reach the panel before its initial snapshot and drop entries
  enablePatches: false,
})

/**
 * Set the token that POSTed html-validate reports must carry in the `x-nuxt-hints-token` header.
 * Until it is set, every report is rejected.
 */
export function setHtmlValidateReportToken(token: string) {
  reportToken = token
}

export function storeHtmlValidateReport(report: HtmlValidateReport) {
  if (getHtmlValidateReports().some(existing => existing.id === report.id)) {
    return false
  }
  htmlValidateState.mutate((state) => {
    state.reports.push(report)
  })
  return true
}

export function getHtmlValidateReports() {
  return htmlValidateState.value().reports
}

export function clearHtmlValidateReport(id: string) {
  let removed = 0
  htmlValidateState.mutate((state) => {
    const index = state.reports.findIndex(r => r.id === id)
    if (index !== -1) {
      state.reports.splice(index, 1)
      removed = 1
    }
  })
  return { removed }
}

export function getHandler() {
  return jsonResponse(getHtmlValidateReports())
}

export async function postHandler(request: Request) {
  if (!hasReportToken(request)) {
    return errorResponse(401, 'Unauthorized')
  }
  const body = await readJsonBody<unknown>(request)
  if (!isHtmlValidateReport(body)) {
    return errorResponse(400, 'Invalid payload')
  }
  storeHtmlValidateReport(body)
  return new Response(null, { status: 201 })
}

export function deleteHandler(_request: Request, id: string | undefined) {
  if (typeof id !== 'string' || !id) {
    return errorResponse(404, 'Not Found')
  }
  clearHtmlValidateReport(id)
  return new Response(null, { status: 204 })
}

// no token set means no report is accepted
function hasReportToken(request: Request): boolean {
  if (!reportToken) return false
  const received = Buffer.from(request.headers.get(REPORT_TOKEN_HEADER) ?? '')
  const expected = Buffer.from(reportToken)
  return received.length === expected.length && timingSafeEqual(received, expected)
}

function isHtmlValidateReport(body: unknown): body is HtmlValidateReport {
  const report = body as Partial<HtmlValidateReport> | null | undefined
  return typeof report?.id === 'string'
    && report.id.length > 0
    && report.id.length <= MAX_REPORT_ID_LENGTH
    && typeof report.path === 'string'
    && typeof report.html === 'string'
    && Array.isArray(report.results)
    && report.results.every(result => Array.isArray(result?.messages) && result.messages.every(isMessage))
}

function isMessage(message: unknown): boolean {
  const m = message as Partial<Message> | null | undefined
  return typeof m?.message === 'string'
    && (typeof m.ruleId === 'string' || m.ruleId === undefined)
    && typeof m.severity === 'number'
    && typeof m.line === 'number'
    && typeof m.column === 'number'
}
