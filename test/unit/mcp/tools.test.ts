import { describe, it, expect } from 'vitest'
import { HINTS_RPC_FUNCTIONS } from '../../../src/runtime/core/mcp'
import { clearHydrationMismatchesTool } from '../../../src/runtime/hydration/mcp'
import { clearLazyLoadHintTool } from '../../../src/runtime/lazy-load/mcp'

describe('mcp tools', () => {
  it('exposes every Hints RPC function to agents', () => {
    expect(HINTS_RPC_FUNCTIONS).toHaveLength(6)
    for (const fn of HINTS_RPC_FUNCTIONS) {
      expect(fn.agent?.description).toBeTruthy()
    }
  })

  it('marks queries read-only and dismiss actions destructive', () => {
    for (const fn of HINTS_RPC_FUNCTIONS) {
      expect(fn.agent?.safety).toBe(fn.type === 'query' ? 'read' : 'destructive')
    }
  })

  it('advertises typed arguments and still validates them', async () => {
    const [ids] = clearHydrationMismatchesTool.args
    expect(ids!['~standard'].jsonSchema.input({ target: 'draft-2020-12' })).toMatchObject({
      type: 'array',
      items: { type: 'string' },
      description: expect.any(String),
    })
    expect(await ids!['~standard'].validate(['a'])).toMatchObject({ value: ['a'] })
    expect(await ids!['~standard'].validate('a')).toHaveProperty('issues')

    const [id] = clearLazyLoadHintTool.args
    expect(id!['~standard'].jsonSchema.input({ target: 'draft-2020-12' })).toMatchObject({ type: 'string' })
  })
})
