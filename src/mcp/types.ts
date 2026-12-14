import type { DevToolsNodeContext } from '@vitejs/devtools-kit'

/** A Hints RPC function as `ctx.scope('nuxt-hints').rpc.register` takes it, `agent` field included. */
export type HintsRpcFunction = Parameters<DevToolsNodeContext['rpc']['register']>[0]
