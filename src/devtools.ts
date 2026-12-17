import { NUXT_DEVTOOLS_GROUP_ID, onDevtoolsReady } from '@nuxt/devtools-kit'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Nuxt, RequestEvent } from '@nuxt/schema'
import { addDevServerHandler, type Resolver } from '@nuxt/kit'
import { eventHandler, toWebRequest } from 'h3'
import { joinURL } from 'ufo'
import { consola } from 'consola'
import { RPC_NAMESPACE, SHARED_STATE_KEYS } from './runtime/core/rpc-types'
import { HINTS_ROUTE } from './runtime/core/server/types'
import {
  createHintsHandler,
  hydrationState,
  lazyLoadState,
  htmlValidateState,
  getHydrationMismatches,
  getLazyLoadHints,
  getHtmlValidateReports,
} from './devtools-handlers'
import { HINTS_RPC_FUNCTIONS, registerHintsAgentSurface } from './runtime/core/mcp'

const DEVTOOLS_UI_ROUTE = '/__nuxt-hints'
const DEVTOOLS_UI_LOCAL_PORT = 3300

function addWebDevServerHandler(route: string, handle: (request: Request, url: URL) => Response | Promise<Response>) {
  addDevServerHandler({
    route,
    handler: {
      nuxt: (event: RequestEvent) => handle(event.req, event.url),
      nitro2: eventHandler((event) => {
        const request = toWebRequest(event)
        return handle(request, new URL(request.url))
      }),
    },
  })
}

function relativePath(url: URL, base: string) {
  const pathname = url.pathname
  if (base !== '/' && (pathname === base || pathname.startsWith(`${base}/`))) {
    return pathname.slice(base.length) || '/'
  }
  return pathname
}

export function setupDevToolsUI(nuxt: Nuxt, resolver: Resolver) {
  const clientPath = resolver.resolve('./client')
  const isProductionBuild = existsSync(clientPath)
  // the browser requests everything under the host `app.baseURL`
  const devtoolsUiRoute = joinURL(nuxt.options.app.baseURL, DEVTOOLS_UI_ROUTE)
  const hintsApiRoute = joinURL(nuxt.options.app.baseURL, HINTS_ROUTE)

  if (isProductionBuild) {
    serveBuiltClient(nuxt, clientPath, devtoolsUiRoute)
  }
  else {
    proxyLocalClient(devtoolsUiRoute)
  }
  const handleHintsRequest = createHintsHandler()
  addWebDevServerHandler(
    joinURL(hintsApiRoute, '**'),
    (request, url) => handleHintsRequest(request, relativePath(url, hintsApiRoute)),
  )

  onDevtoolsReady((ctx) => {
    ctx.docks.register({
      id: 'nuxt-hints',
      title: 'Hints',
      icon: 'carbon:idea',
      type: 'iframe',
      url: devtoolsUiRoute,
      groupId: NUXT_DEVTOOLS_GROUP_ID,
      category: 'analyze',
    })

    const { rpc } = ctx.scope(RPC_NAMESPACE)

    for (const fn of HINTS_RPC_FUNCTIONS) {
      rpc.register(fn)
    }

    registerHintsAgentSurface(ctx.agent, () => ({
      hydration: getHydrationMismatches().mismatches,
      lazyLoad: getLazyLoadHints(),
      htmlValidate: getHtmlValidateReports(),
    }))

    // the stores already hold reports posted before DevTools was ready
    Promise.all([
      rpc.sharedState(SHARED_STATE_KEYS.hydration, { sharedState: hydrationState }),
      rpc.sharedState(SHARED_STATE_KEYS.lazyLoad, { sharedState: lazyLoadState }),
      rpc.sharedState(SHARED_STATE_KEYS.htmlValidate, { sharedState: htmlValidateState }),
    ]).catch((error) => {
      consola.withTag('hints').warn('Could not register the Hints shared state with DevTools', error)
    })
  }, nuxt)
}

function serveBuiltClient(nuxt: Nuxt, clientPath: string, route: string) {
  nuxt.hook('vite:serverCreated', async (server) => {
    const sirv = await import('sirv').then(r => r.default || r)
    const serveAssets = sirv(clientPath, { dev: true })
    let html: Promise<string> | undefined

    server.middlewares.use(route, async (req, res, next) => {
      if (!isDocumentRequest(req.headers.accept)) {
        return serveAssets(req, res, next)
      }
      html ??= readFile(join(clientPath, 'index.html'), 'utf8').then(html => rewriteClientBase(html, route))
      res.setHeader('content-type', 'text/html; charset=utf-8')
      res.end(await html)
    })
  })
}

/**
 * In local development the client is a separate `nuxi dev client` process
 * proxy it under the host app so the dock iframe stays same-origin.
 */
function proxyLocalClient(route: string) {
  const target = `http://localhost:${DEVTOOLS_UI_LOCAL_PORT}`

  async function proxy(request: Request, url: URL, rewriteHtml: boolean) {
    const targetPath = rewriteHtml && route !== DEVTOOLS_UI_ROUTE
      ? url.pathname.replace(route, DEVTOOLS_UI_ROUTE)
      : url.pathname
    const headers = new Headers(request.headers)
    headers.delete('host')
    const upstream = await fetch(target + targetPath + url.search, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
      // @ts-expect-error undici option, needed to forward a streamed body
      duplex: 'half',
    })
    if (rewriteHtml && isDocumentRequest(request.headers.get('accept') ?? undefined)) {
      const html = rewriteClientBase(await upstream.text(), route)
      return new Response(html, {
        status: upstream.status,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    }
    const responseHeaders = new Headers(upstream.headers)
    responseHeaders.delete('content-encoding')
    responseHeaders.delete('content-length')
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders })
  }

  addWebDevServerHandler(joinURL(route, '**'), (request, url) => proxy(request, url, true))

  if (route !== DEVTOOLS_UI_ROUTE) {
    // the client's own absolute asset URLs are not prefixed with the host `app.baseURL`
    addWebDevServerHandler(joinURL(DEVTOOLS_UI_ROUTE, '**'), (request, url) => proxy(request, url, false))
  }
}

function rewriteClientBase(html: string, route: string) {
  return route === DEVTOOLS_UI_ROUTE ? html : html.replaceAll(DEVTOOLS_UI_ROUTE, route)
}

function isDocumentRequest(accept: string | undefined) {
  return Boolean(accept?.includes('text/html'))
}
