import { createSharedState } from '@vitejs/devtools-kit/utils/shared-state'
import type { HydrationMismatchPayload } from './types'
import type { HydrationSharedState } from '../core/rpc-types'
import { errorResponse, jsonResponse, readJsonBody } from '../core/server/types'

const MAX_MISMATCHES = 20

export const hydrationState = createSharedState<HydrationSharedState>({
  initialValue: { mismatches: [] },
  // a patch can reach the panel before its initial snapshot and drop entries
  enablePatches: false,
})

export function getHydrationMismatches() {
  return hydrationState.value()
}

export function clearHydrationMismatches(ids: string[]) {
  let removed = 0
  hydrationState.mutate((state) => {
    for (const id of ids) {
      const index = state.mismatches.findIndex(m => m.id === id)
      if (index !== -1) {
        state.mismatches.splice(index, 1)
        removed++
      }
    }
  })
  return { removed }
}

export function getHandler() {
  return jsonResponse(getHydrationMismatches())
}

export async function postHandler(request: Request) {
  const body = await readJsonBody<Omit<HydrationMismatchPayload, 'id'>>(request)
  if (!isPayload(body)) {
    return errorResponse(400, 'Invalid payload')
  }
  const payload: HydrationMismatchPayload = {
    id: crypto.randomUUID(),
    htmlPreHydration: body.htmlPreHydration,
    htmlPostHydration: body.htmlPostHydration,
    componentName: body.componentName,
    fileLocation: body.fileLocation,
  }
  hydrationState.mutate((state) => {
    state.mismatches.push(payload)
    if (state.mismatches.length > MAX_MISMATCHES) {
      state.mismatches.shift()
    }
  })
  return jsonResponse(payload, { status: 201 })
}

export async function deleteHandler(request: Request) {
  const body = await readJsonBody<{ id: string[] }>(request)
  if (!body || !Array.isArray(body.id)) {
    return errorResponse(400, 'Invalid payload')
  }
  clearHydrationMismatches(body.id)
  return new Response(null, { status: 204 })
}

function isPayload(body: unknown): body is Omit<HydrationMismatchPayload, 'id'> {
  if (!body || typeof body !== 'object') return false
  const candidate = body as Record<string, unknown>
  return (candidate.htmlPreHydration === undefined || typeof candidate.htmlPreHydration === 'string')
    && (candidate.htmlPostHydration === undefined || typeof candidate.htmlPostHydration === 'string')
    && (candidate.componentName === undefined || typeof candidate.componentName === 'string')
    && typeof candidate.fileLocation === 'string'
}
