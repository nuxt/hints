import { createSharedState } from '@vitejs/devtools-kit/utils/shared-state'
import type { ComponentLazyLoadData } from './schema'
import { ComponentLazyLoadDataSchema } from './schema'
import { parse, ValiError } from 'valibot'
import type { LazyLoadSharedState } from '../core/rpc-types'
import { errorResponse, jsonResponse, readJsonBody } from '../core/server/types'

export const lazyLoadState = createSharedState<LazyLoadSharedState>({
  initialValue: { hints: [] },
  // a patch can reach the panel before its initial snapshot and drop entries
  enablePatches: false,
})

export function getLazyLoadHints() {
  return lazyLoadState.value().hints
}

/** Returns whether the entry was found and removed. */
export function clearLazyLoadHint(id: string) {
  let removed = 0
  lazyLoadState.mutate((state) => {
    const index = state.hints.findIndex(item => item.id === id)
    if (index !== -1) {
      state.hints.splice(index, 1)
      removed = 1
    }
  })
  return { removed }
}

export function getHandler() {
  return jsonResponse(getLazyLoadHints())
}

export async function postHandler(request: Request) {
  const body = await readJsonBody(request)
  let parsed: ComponentLazyLoadData
  try {
    parsed = parse(ComponentLazyLoadDataSchema, body)
  }
  catch (error) {
    if (error instanceof ValiError) {
      return jsonResponse({ error: 'Validation failed', message: error.message }, { status: 400 })
    }
    throw error
  }
  lazyLoadState.mutate((state) => {
    if (!state.hints.some(item => item.id === parsed.id)) {
      state.hints.push(parsed)
    }
  })
  return new Response(null, { status: 201 })
}

export function deleteHandler(_request: Request, id: string | undefined) {
  if (!id) {
    return errorResponse(400, 'ID is required')
  }
  if (!getLazyLoadHints().some(item => item.id === id)) {
    return errorResponse(404, 'Entry not found')
  }
  clearLazyLoadHint(id)
  return new Response(null, { status: 204 })
}
