import { createSharedState } from '@vitejs/devtools-kit/utils/shared-state'
import type { HtmlValidateReport } from './types'
import type { HtmlValidateSharedState } from '../core/rpc-types'
import { errorResponse, jsonResponse, readJsonBody } from '../core/server/types'

export const htmlValidateState = createSharedState<HtmlValidateSharedState>({
  initialValue: { reports: [] },
  // a patch can reach the panel before its initial snapshot and drop entries
  enablePatches: false,
})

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
  const body = await readJsonBody<HtmlValidateReport>(request)
  if (!body || typeof body.id !== 'string') {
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
