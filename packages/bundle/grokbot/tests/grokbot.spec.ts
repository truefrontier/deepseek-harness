/**
 * The bundle's substance is its patch file: the `dsh.bundle.patch` manifest
 * field must name a real, parseable patch list.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as yaml from 'js-yaml'
import { Context } from '@deepseek-ai/cordis'
import { entryListSchema } from '@deepseek-ai/cordis-plugin-include'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'
import * as GrokbotInvariant from '../src/invariant.ts'

describe('dsh-bundle-grokbot', () => {
  it('declares a parseable patch list that inserts the grokbot host plane', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const manifest = JSON.parse(
      readFileSync(resolve(root, 'package.json'), 'utf8'),
    ) as {
      dependencies?: Record<string, string>
      dsh?: { bundle?: { patch?: string } }
    }
    expect(manifest.dsh?.bundle?.patch).toBe('./cordis.patch.yml')
    const parsed = yaml.load(
      readFileSync(resolve(root, manifest.dsh!.bundle!.patch!), 'utf8'),
      { schema: entryListSchema },
    )
    expect(Array.isArray(parsed)).toBe(true)
    const patches = parsed as {
      id?: string
      disabled?: boolean
      config?: { persona?: string }
      insert?: { id?: string; name?: string; config?: Record<string, unknown> }[]
    }[]
    expect(patches.some(patch => patch.id === 'subprocess' && patch.disabled === true)).toBe(true)
    expect(patches.some(patch => patch.id === 'fs-sandbox' && patch.disabled === true)).toBe(true)
    expect(patches.some(patch => patch.id === 'ui-workspace' && patch.disabled === true)).toBe(true)
    expect(patches.find(patch => patch.id === 'system-prompt')?.config?.persona).toContain('create_bot')
    const rows = patches.flatMap(patch => patch.insert ?? [])
    expect(rows.find(row => row.id === 'e2b')?.config?.['persist']).toBe(true)
    expect(rows.some(row => row.name === '@deepseek-ai/dsh-bot-roster')).toBe(true)
    expect(rows.some(row => row.name === '@deepseek-ai/dsh-computer-use')).toBe(true)
    expect(rows.some(row => row.name === '@deepseek-ai/dsh-routines')).toBe(true)
    expect(rows.some(row => row.name === '@deepseek-ai/dsh-auto-review')).toBe(true)
    expect(rows.some(row => row.name === '@deepseek-ai/dsh-mcp-plugins')).toBe(true)
    expect(rows.some(row => row.name === '@deepseek-ai/dsh-client-ui-grokbot')).toBe(true)
    expect(rows.some(row => row.name === '@deepseek-ai/dsh-schedule')).toBe(true)
    expect(manifest.dependencies).not.toHaveProperty('@deepseek-ai/dsh-experimental-agent-team')
    expect(manifest.dependencies).not.toHaveProperty('@deepseek-ai/dsh-experimental-tool-agent-team')
  })

  it('registers the empty invariant companion', async () => {
    const ctx = new Context()
    await ctx.plugin(InvariantRegistry, { enabled: true })
    await expect(ctx.plugin(GrokbotInvariant).await()).resolves.toBeDefined()
  })
})
