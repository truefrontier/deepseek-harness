/**
 * Add, update, and drop live mcp-client fibers to match settings.
 * @module @deepseek-ai/dsh-mcp-plugins/sync
 */

import type { Context } from '@deepseek-ai/cordis'
import type { McpServerSpec } from './domain.ts'
import { mcpMountKey, toMcpClientConfig } from './domain.ts'
import { mountMcpServer, type McpFiber } from './mount.ts'

/** One live mount. */
export interface LiveMcpMount {
  /** Identity of the current config. */
  key: string
  /** Cordis child fiber. */
  fiber: McpFiber
}

/**
 * Reconcile live mcp-client fibers with the current server list.
 * @param ctx - host context.
 * @param servers - canonical settings.
 * @param live - mutating map keyed by serverName.
 * @param mount - fiber factory (production: {@link mountMcpServer}).
 */
export async function syncMcpServers(
  ctx: Context,
  servers: readonly McpServerSpec[],
  live: Map<string, LiveMcpMount>,
  mount: typeof mountMcpServer = mountMcpServer,
): Promise<void> {
  const wanted = new Map(servers.map(spec => [spec.serverName, spec]))
  for (const [name, current] of [...live]) {
    const next = wanted.get(name)
    if (next === undefined || mcpMountKey(next) !== current.key) {
      await current.fiber.dispose()
      live.delete(name)
    }
  }
  for (const spec of servers) {
    if (live.has(spec.serverName)) continue
    const fiber = mount(ctx, toMcpClientConfig(spec))
    await fiber
    live.set(spec.serverName, { key: mcpMountKey(spec), fiber })
  }
}
