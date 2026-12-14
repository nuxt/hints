import * as v from 'valibot'
import { toStandardJsonSchema } from '@valibot/to-json-schema'
import { SERVER_RPC_NAMES } from '../runtime/core/rpc-types'
import { clearLazyLoadHint, getLazyLoadHints } from '../runtime/lazy-load/handlers'
import type { HintsRpcFunction } from './types'

const tags = ['nuxt-hints', 'lazy-load', 'performance']

export const getLazyLoadHintsTool = {
  name: SERVER_RPC_NAMES.getLazyLoadHints,
  type: 'query',
  handler: getLazyLoadHints,
  agent: {
    title: 'List lazy-load suggestions',
    description: 'List, per route, the components that are imported directly and whether each was rendered during SSR or hydration. An import with rendered: false is a candidate for lazy loading: add the Lazy prefix to the component, or wrap the import in defineAsyncComponent, in the file named by importedBy.',
    safety: 'read',
    tags,
  },
} satisfies HintsRpcFunction

export const clearLazyLoadHintTool = {
  name: SERVER_RPC_NAMES.clearLazyLoadHint,
  type: 'action',
  args: [toStandardJsonSchema(v.pipe(v.string(), v.description('Id of the lazy-load entry (one per route) to dismiss.')))],
  handler: clearLazyLoadHint,
  agent: {
    title: 'Dismiss a lazy-load suggestion',
    description: 'Remove one route\'s lazy-load suggestions from the Hints panel by id, once handled. The id comes from the list tool.',
    safety: 'destructive',
    tags,
    examples: [{ args: ['<hint id>'] }],
  },
} satisfies HintsRpcFunction
