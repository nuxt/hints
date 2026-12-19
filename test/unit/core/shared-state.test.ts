import { describe, it, expect, beforeEach } from 'vitest'
import { createHintsHandler } from '../../../src/devtools-handlers'
import { hydrationState, clearHydrationMismatches } from '../../../src/runtime/hydration/handlers'
import { lazyLoadState } from '../../../src/runtime/lazy-load/handlers'
import { htmlValidateState, storeHtmlValidateReport, clearHtmlValidateReport } from '../../../src/runtime/html-validate/api-handlers'
import type { SharedStatePatch } from '@vitejs/devtools-kit/utils/shared-state'

const handle = createHintsHandler()

function postHydration(index: number) {
  return handle(new Request('http://localhost/__nuxt_hints/hydration', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ componentName: `C${index}`, fileLocation: `c${index}.vue` }),
  }), '/hydration')
}

describe('hints shared state', () => {
  beforeEach(() => {
    hydrationState.mutate((state) => {
      state.mismatches = []
    })
    lazyLoadState.mutate((state) => {
      state.hints = []
    })
    htmlValidateState.mutate((state) => {
      state.reports = []
    })
  })

  it('sends the full state, not patches, for each stored hydration mismatch', async () => {
    const updates: { state: unknown, patches: SharedStatePatch[] | undefined }[] = []
    const off = hydrationState.on('updated', (state, patches) => {
      updates.push({ state, patches })
    })

    await postHydration(1)
    off()

    expect(updates).toHaveLength(1)
    expect(updates[0]!.patches).toBeUndefined()
    expect(updates[0]!.state).toMatchObject({ mismatches: [{ componentName: 'C1' }] })
  })

  it('keeps only the 20 most recent hydration mismatches', async () => {
    for (let i = 0; i < 21; i++) {
      await postHydration(i)
    }

    const { mismatches } = hydrationState.value()
    expect(mismatches).toHaveLength(20)
    expect(mismatches[0]!.componentName).toBe('C1')
  })

  it('does not emit when clearing unknown ids', () => {
    let updates = 0
    const off = hydrationState.on('updated', () => {
      updates++
    })

    expect(clearHydrationMismatches(['missing'])).toEqual({ removed: 0 })
    off()

    expect(updates).toBe(0)
  })

  it('reports how many entries a clear removed', async () => {
    await postHydration(1)
    await postHydration(2)
    const [first] = hydrationState.value().mismatches
    expect(clearHydrationMismatches([first!.id, 'missing'])).toEqual({ removed: 1 })
    expect(clearHtmlValidateReport('missing')).toEqual({ removed: 0 })
  })

  it('ignores a duplicate HTML validation report', () => {
    expect(storeHtmlValidateReport({ id: 'r1' } as never)).toBe(true)
    expect(storeHtmlValidateReport({ id: 'r1' } as never)).toBe(false)
    expect(htmlValidateState.value().reports).toHaveLength(1)
  })
})
