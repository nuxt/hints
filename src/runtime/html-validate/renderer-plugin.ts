import type { RendererPlugin } from 'nuxt/server'
import { HtmlValidate, type ConfigData, type RuleConfig } from 'html-validate'
import { randomUUID } from 'node:crypto'
import { stringify } from 'devalue'
import type { HtmlValidateReport } from './types'
import { format } from 'prettier/standalone'
import html from 'prettier/parser-html'
import { getDevServerCA, getDevServerOrigin, getFeatureOptions, getHintsApiRoute } from '../core/features'
import { defu } from 'defu'
import { REPORT_TOKEN_HEADER } from '../core/server/types'
import { getReportToken } from '../core/server/report-token'
import { request } from 'node:https'
import { rootCertificates } from 'node:tls'

const REPORT_TIMEOUT = 5000

const DEFAULT_EXTENDS = [
  'html-validate:standard',
  'html-validate:document',
  'html-validate:browser',
]

const DEFAULT_RULES: RuleConfig = {
  'svg-focusable': 'off',
  'no-unknown-elements': 'error',
  'void-style': 'off',
  'no-trailing-whitespace': 'off',
  // Conflict with Nuxt defaults
  'require-sri': 'off',
  'attribute-boolean-style': 'off',
  'doctype-style': 'off',
  // Unreasonable rule
  'no-inline-style': 'off',
}

interface RenderHTMLContext {
  htmlAttrs: string[]
  head: string[]
  bodyAttrs: string[]
  bodyPrepend: string[]
  body: string[]
  bodyAppend: string[]
}

const joinTags = (tags: string[]) => tags.join('')
const joinAttrs = (chunks: string[]) => (chunks.length ? ' ' + chunks.join(' ') : '')

export function renderHTMLDocument(ctx: RenderHTMLContext) {
  return '<!DOCTYPE html>'
    + `<html${joinAttrs(ctx.htmlAttrs)}>`
    + `<head>${joinTags(ctx.head)}</head>`
    + `<body${joinAttrs(ctx.bodyAttrs)}>${joinTags(ctx.bodyPrepend)}${joinTags(ctx.body)}${joinTags(ctx.bodyAppend)}</body>`
    + '</html>'
}

async function reportToDevServer(data: HtmlValidateReport) {
  // configured by the module, never derived from request headers
  // null when DevTools is off
  const origin = getDevServerOrigin()
  if (!origin) return
  const url = new URL(`${getHintsApiRoute()}/html-validate`, origin)
  const body = JSON.stringify(data)
  const ca = getDevServerCA()
  try {
    if (url.protocol === 'https:' && ca.length) {
      await postWithCA(url, body, ca)
    }
    else {
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [REPORT_TOKEN_HEADER]: getReportToken() },
        body,
        signal: AbortSignal.timeout(REPORT_TIMEOUT),
      })
    }
  }
  catch (error) {
    console.debug('[hints] Could not report the html-validate result to the dev server', error)
  }
}

// `fetch` cannot take extra CAs: trust the dev certificate for this request only, verification stays on
function postWithCA(url: URL, body: string, ca: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), [REPORT_TOKEN_HEADER]: getReportToken() },
      ca: [...rootCertificates, ...ca],
      timeout: REPORT_TIMEOUT,
    }, (res) => {
      res.resume()
      res.on('end', resolve)
      res.on('error', reject)
    })
    req.on('timeout', () => req.destroy(new Error('Request timed out')))
    req.on('error', reject)
    req.end(body)
  })
}

function getRequestPath(event: unknown): string {
  const e = event as { url?: unknown, path?: unknown }
  if (e.url instanceof URL) return e.url.pathname
  if (typeof e.path === 'string') return e.path
  if (typeof e.url === 'string') return e.url.split('?')[0] || '/'
  return '/'
}

export default (({ hooks }) => {
  const opts: ConfigData = defu({
    extends: DEFAULT_EXTENDS,
    rules: DEFAULT_RULES,
  }, getFeatureOptions('htmlValidate') ?? {})

  const validator = new HtmlValidate(opts)

  hooks.hook('render:html', async (htmlContext, { event, streaming }) => {
    // streamed page is validated chunk by chunk by the browser
    if (streaming) return
    try {
      const formattedBody = await format(renderHTMLDocument(htmlContext), { plugins: [html], parser: 'html' })
      const results = await validator.validateString(formattedBody)

      if (results.errorCount > 0) {
        const data: HtmlValidateReport = {
          id: randomUUID(),
          path: getRequestPath(event),
          html: formattedBody,
          results: results.results,
        }
        htmlContext.bodyAppend.push(`<script id="hints-html-validate" type="application/json">${stringify(data)}</script>`)
        await reportToDevServer(data)
      }
    }
    catch (error) {
      // https://github.com/nuxt/hints/issues/360
      // html validate can throw errors for some html
      console.warn('HTML Validate error:', error instanceof Error ? error.message : String(error))
    }
  })
}) satisfies RendererPlugin
