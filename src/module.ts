import { defineNuxtModule, addPlugin, createResolver, addBuildPlugin, addComponent, addRendererPlugin, addTemplate } from '@nuxt/kit'
import { setupDevToolsUI } from './devtools'
import { InjectHydrationPlugin } from './plugins/hydration'
import { LazyLoadHintPlugin } from './plugins/lazy-load'
import type { Features } from './runtime/core/types'
import { isFeatureDevtoolsEnabled, isFeatureEnabled } from './features'
import { HINTS_ROUTE } from './runtime/core/server/types'
import { joinURL } from 'ufo'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { setHtmlValidateReportToken } from './runtime/html-validate/api-handlers'

// Module options TypeScript interface definition
export interface ModuleOptions {
  devtools: boolean
  features: Partial<Features>
}

const moduleName = '@nuxt/hints'

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: moduleName,
    configKey: 'hints',
    compatibility: {
      // `nuxt/server` dev handlers and renderer plugins (`addRendererPlugin`)
      nuxt: '>=4.7.0',
    },
  },
  defaults: {
    devtools: true,
    features: {
      hydration: true,
      lazyLoad: true,
      webVitals: true,
      thirdPartyScripts: true,
      htmlValidate: true,
    },
  },
  setup(options, nuxt) {
    if (!nuxt.options.dev) {
      return
    }
    const resolver = createResolver(import.meta.url)

    let devServerCaRoot: string | undefined
    nuxt.hook('listen', (_server, listener) => {
      devServerCaRoot = (listener as { https?: { caRoot?: string } }).https?.caRoot
    })

    const hintsConfig = addTemplate({
      filename: 'hints-config.mjs',
      getContents: () => [
        `export const features = ${JSON.stringify(options.features)}`,
        `export const apiRoute = ${JSON.stringify(joinURL(nuxt.options.app.baseURL, HINTS_ROUTE))}`,
        `export const devServerOrigin = ${JSON.stringify(options.devtools ? getDevServerOrigin(nuxt.options.devServer.url) : null)}`,
        `export const devServerCA = ${JSON.stringify(options.devtools ? getDevServerCA(nuxt.options.devServer.https, devServerCaRoot) : [])}`,
      ].join('\n'),
      write: true,
    })

    nuxt.options.alias['#shared/hints-config'] = hintsConfig.dst

    // html-validate reports come from the server renderer, so only it gets the token
    const reportToken = randomBytes(32).toString('base64url')
    setHtmlValidateReportToken(reportToken)
    const hintsServerConfig = addTemplate({
      filename: 'hints-server-config.mjs',
      getContents: () => `export const reportToken = ${JSON.stringify(reportToken)}`,
      write: true,
    })
    nuxt.options.alias['#shared/hints-server-config'] = hintsServerConfig.dst

    // core
    addPlugin(resolver.resolve('./runtime/core/plugins/features.client'))
    addComponent({
      name: 'NuxtIsland',
      filePath: resolver.resolve('./runtime/core/components/nuxt-island'),
      priority: 1000,
    })

    // performances
    if (isFeatureEnabled(options, 'webVitals')) {
      addPlugin(resolver.resolve('./runtime/web-vitals/plugin.client'))
    }

    // hydration
    if (isFeatureEnabled(options, 'hydration')) {
      addPlugin(resolver.resolve('./runtime/hydration/plugin.client'))
      addBuildPlugin(InjectHydrationPlugin)
    }

    // lazy-load suggestions
    if (isFeatureEnabled(options, 'lazyLoad')) {
      addPlugin(resolver.resolve('./runtime/lazy-load/plugin.client'))
      nuxt.hook('modules:done', () => {
        // hack to ensure the plugins runs after everything else. But before vite:import-analysis
        addBuildPlugin(LazyLoadHintPlugin, { client: false })
        addBuildPlugin(LazyLoadHintPlugin, { server: false })
      })
    }

    // third-party scripts
    if (isFeatureEnabled(options, 'thirdPartyScripts')) {
      addPlugin(resolver.resolve('./runtime/third-party-scripts/plugin.client'))
      if (isFeatureDevtoolsEnabled(options, 'thirdPartyScripts')) {
        addRendererPlugin(resolver.resolve('./runtime/third-party-scripts/renderer-plugin'))
      }
    }

    // html-validate
    if (isFeatureEnabled(options, 'htmlValidate')) {
      addPlugin(resolver.resolve('./runtime/html-validate/plugin.client'))
      addRendererPlugin(resolver.resolve('./runtime/html-validate/renderer-plugin'))
    }

    nuxt.hook('prepare:types', ({ references }) => {
      references.push({
        types: resolver.resolve('./runtime/types.d.ts'),
      })
    })

    if (options.devtools) {
      setupDevToolsUI(nuxt, resolver)
      addPlugin(resolver.resolve('./runtime/core/plugins/vue-tracer-state.client'))
    }

    nuxt.options.build.transpile.push(moduleName)
  },
})

/** Origin the server renderer reaches the dev server on; a wildcard bind address is not connectable everywhere (Windows). */
function getDevServerOrigin(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.hostname === '0.0.0.0' || parsed.hostname === '[::]') parsed.hostname = 'localhost'
    return parsed.origin
  }
  catch {
    return null
  }
}

/** Certificates the server renderer trusts when reporting to a `nuxt dev --https` server, since Node ignores the system trust store. */
function getDevServerCA(https: unknown, caRoot: string | undefined): string[] {
  const ca: string[] = []
  const cert = https && typeof https === 'object' && 'cert' in https ? https.cert : undefined
  if (typeof cert === 'string') {
    // `devServer.https.cert` is either the PEM itself or a path to it
    if (cert.includes('-----BEGIN')) ca.push(cert)
    else if (existsSync(cert)) ca.push(readFileSync(cert, 'utf8'))
  }
  // mkcert-issued certificates chain up to its local root
  const rootCA = caRoot ? join(caRoot, 'rootCA.pem') : undefined
  if (rootCA && existsSync(rootCA)) ca.push(readFileSync(rootCA, 'utf8'))
  return ca
}
