import { describe, it, expect, beforeEach } from 'vitest'
import { createHintsHandler } from '../../../src/devtools-handlers'
import { getLazyLoadHints, lazyLoadState } from '../../../src/runtime/lazy-load/handlers'
import { getHydrationMismatches, hydrationState } from '../../../src/runtime/hydration/handlers'
import { getHtmlValidateReports, htmlValidateState, setHtmlValidateReportToken } from '../../../src/runtime/html-validate/api-handlers'
import type { ComponentLazyLoadData } from '../../../src/runtime/lazy-load/schema'

const handle = createHintsHandler()
const TOKEN = { 'x-nuxt-hints-token': 'test-token' }

function request(path: string, init?: RequestInit) {
  return handle(new Request(`http://localhost/__nuxt_hints${path}`, init), path)
}

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

const lazyLoadPayload: ComponentLazyLoadData = {
  id: 'test-id',
  route: '/lazy-test',
  state: {
    pageLoaded: true,
    hasReported: true,
    directImports: [
      {
        componentName: 'HeavyComponent',
        importSource: '~/components/HeavyComponent.vue',
        importedBy: 'pages/lazy-test.vue',
        rendered: false,
      },
    ],
  },
}

describe('hints handler', () => {
  beforeEach(() => {
    lazyLoadState.mutate((state) => {
      state.hints = []
    })
    hydrationState.mutate((state) => {
      state.mismatches = []
    })
    setHtmlValidateReportToken('test-token')
    htmlValidateState.mutate((state) => {
      state.reports = []
    })
  })

  it('POST /lazy-load responds 201', async () => {
    const res = await post('/lazy-load', lazyLoadPayload)

    expect(res.status).toBe(201)
    expect(getLazyLoadHints()).toHaveLength(1)
  })

  it('POST /lazy-load responds 400 on invalid payload', async () => {
    const res = await post('/lazy-load', { id: 'broken' })

    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ error: 'Validation failed' })
  })

  it('GET /lazy-load returns the stored hints as JSON', async () => {
    lazyLoadState.mutate((state) => {
      state.hints.push(lazyLoadPayload)
    })

    const res = await request('/lazy-load')

    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/json')
    expect(await res.json()).toEqual([lazyLoadPayload])
  })

  it('DELETE /lazy-load/:id responds 204', async () => {
    lazyLoadState.mutate((state) => {
      state.hints.push(lazyLoadPayload)
    })

    const res = await request('/lazy-load/test-id', { method: 'DELETE' })

    expect(res.status).toBe(204)
    expect(getLazyLoadHints()).toHaveLength(0)
  })

  it('DELETE /lazy-load/:id responds 404 for an unknown id', async () => {
    const res = await request('/lazy-load/missing', { method: 'DELETE' })

    expect(res.status).toBe(404)
  })

  it('DELETE /lazy-load/:id/extra responds 404 and deletes nothing', async () => {
    lazyLoadState.mutate((state) => {
      state.hints.push(lazyLoadPayload)
    })

    const res = await request('/lazy-load/test-id/extra', { method: 'DELETE' })

    expect(res.status).toBe(404)
    expect(getLazyLoadHints()).toHaveLength(1)
  })

  it('DELETE /lazy-load/:id responds 400 on malformed percent-encoding', async () => {
    lazyLoadState.mutate((state) => {
      state.hints.push(lazyLoadPayload)
    })

    const res = await request('/lazy-load/%ZZ', { method: 'DELETE' })

    expect(res.status).toBe(400)
    expect(getLazyLoadHints()).toHaveLength(1)
  })

  it('POST /hydration responds 201 with the stored payload', async () => {
    const res = await post('/hydration', {
      componentName: 'Foo',
      fileLocation: 'components/Foo.vue',
    })

    expect(res.status).toBe(201)
    expect(getHydrationMismatches().mismatches).toHaveLength(1)
    expect(await res.json()).toMatchObject({ id: getHydrationMismatches().mismatches[0]!.id, componentName: 'Foo' })
  })

  it('POST /hydration responds 400 on invalid payload', async () => {
    const res = await post('/hydration', { componentName: 42 })

    expect(res.status).toBe(400)
    expect(getHydrationMismatches().mismatches).toHaveLength(0)
  })

  it('DELETE /hydration clears the given ids', async () => {
    hydrationState.mutate((state) => {
      state.mismatches.push(
        { id: 'a', componentName: 'A', fileLocation: 'a.vue', htmlPreHydration: '', htmlPostHydration: '' },
        { id: 'b', componentName: 'B', fileLocation: 'b.vue', htmlPreHydration: '', htmlPostHydration: '' },
      )
    })

    const res = await request('/hydration', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: ['a'] }),
    })

    expect(res.status).toBe(204)
    expect(getHydrationMismatches().mismatches.map(m => m.id)).toEqual(['b'])
  })

  it('POST /hydration accepts a component without a name', async () => {
    // Template-only SFCs have no name, displayName or __name
    const res = await post('/hydration', {
      htmlPreHydration: '<div>1</div>',
      htmlPostHydration: '<div>2</div>',
      fileLocation: 'pages/repro.vue',
    })

    expect(res.status).toBe(201)
    expect(getHydrationMismatches().mismatches).toHaveLength(1)
  })

  it('POST /hydration responds 400 on invalid payload', async () => {
    const res = await post('/hydration', { componentName: 1, fileLocation: 'pages/repro.vue' })

    expect(res.status).toBe(400)
    expect(getHydrationMismatches().mismatches).toHaveLength(0)
  })

  it('POST /html-validate responds 201', async () => {
    const res = await post('/html-validate', { id: 'report-1', path: '/', html: '<p></p>', results: [{ messages: [] }] }, TOKEN)

    expect(res.status).toBe(201)
    expect(getHtmlValidateReports()).toHaveLength(1)
  })

  it.each([
    ['without a token', {}],
    ['with a wrong token', { 'x-nuxt-hints-token': 'wrong-token' }],
  ])('POST /html-validate responds 401 %s', async (_, headers) => {
    const res = await post('/html-validate', { id: 'report-1', path: '/', html: '<p></p>', results: [{ messages: [] }] }, headers)

    expect(res.status).toBe(401)
    expect(getHtmlValidateReports()).toHaveLength(0)
  })

  it('POST /html-validate responds 400 on a message without a position', async () => {
    const res = await post('/html-validate', { id: 'report-2', path: '/', html: '', results: [{ messages: [{ message: 'x', severity: 2 }] }] }, TOKEN)

    expect(res.status).toBe(400)
    expect(getHtmlValidateReports()).toHaveLength(0)
  })

  it.each([
    ['an empty id', ''],
    ['an id longer than 200 characters', 'x'.repeat(201)],
  ])('POST /html-validate responds 400 on %s', async (_, id) => {
    const res = await post('/html-validate', { id, path: '/', html: '<p></p>', results: [{ messages: [] }] }, TOKEN)
    expect(res.status).toBe(400)
    expect(getHtmlValidateReports()).toHaveLength(0)
  })

  it('POST /html-validate responds 400 on a report without results', async () => {
    const res = await post('/html-validate', { id: 'broken' }, TOKEN)

    expect(res.status).toBe(400)
    expect(getHtmlValidateReports()).toHaveLength(0)
  })

  it('unknown routes respond 404 instead of falling through', async () => {
    const res = await request('/unknown')

    expect(res.status).toBe(404)
  })

  it('unsupported methods respond 405', async () => {
    const res = await request('/hydration', { method: 'PUT' })

    expect(res.status).toBe(405)
  })
})
