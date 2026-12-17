import * as v from 'valibot'
import { toStandardJsonSchema } from '@valibot/to-json-schema'
import { SERVER_RPC_NAMES } from '../../core/rpc-types'
import { clearHydrationMismatches, getHydrationMismatches } from '../handlers'
import { UNTRUSTED_DATA_NOTE } from '../../core/mcp/types'
import type { HintsRpcFunction } from '../../core/mcp/types'

const tags = ['nuxt-hints', 'hydration']

export const getHydrationMismatchesTool = {
  name: SERVER_RPC_NAMES.getHydrationMismatches,
  type: 'query',
  handler: getHydrationMismatches,
  agent: {
    title: 'List hydration mismatches',
    description: `List the hydration mismatches Nuxt Hints recorded in the running app (latest 20). Each entry has an id, the component name, its source file, and the HTML rendered on the server (htmlPreHydration) and on the client (htmlPostHydration). Compare the two HTML strings to find the non-deterministic value, then fix it in the source file. ${UNTRUSTED_DATA_NOTE}`,
    safety: 'read',
    tags,
  },
} satisfies HintsRpcFunction

export const clearHydrationMismatchesTool = {
  name: SERVER_RPC_NAMES.clearHydrationMismatches,
  type: 'action',
  args: [toStandardJsonSchema(v.pipe(v.array(v.string()), v.description('Ids of the hydration mismatches to dismiss.')))],
  handler: clearHydrationMismatches,
  agent: {
    title: 'Dismiss hydration mismatches',
    description: 'Remove hydration mismatches from the Hints panel by id, once they are fixed. The ids come from the list tool. A mismatch that still happens is reported again on the next page load.',
    safety: 'destructive',
    tags,
    examples: [{ args: [['<mismatch id>']], description: 'Dismiss one mismatch' }],
  },
} satisfies HintsRpcFunction
