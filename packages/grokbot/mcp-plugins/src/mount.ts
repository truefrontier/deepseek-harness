/**
 * Mount one `@deepseek-ai/dsh-mcp-client` instance. Isolated so tests can
 * substitute a fake without spawning MCP servers.
 * @module @deepseek-ai/dsh-mcp-plugins/mount
 */

import type { Context } from '@deepseek-ai/cordis'
import * as McpClient from '@deepseek-ai/dsh-mcp-client'
import type { Config as McpClientConfig } from '@deepseek-ai/dsh-mcp-client'

/** One live mcp-client fiber. */
export type McpFiber = ReturnType<Context['plugin']>

/**
 * Load one mcp-client fiber. `failOnStartupError` stays false so a missing
 * server cannot block grokbot boot.
 * @param ctx - host context with `ctx.tools`.
 * @param config - one mcp-client config.
 * @returns the child fiber.
 */
export function mountMcpServer(ctx: Context, config: McpClientConfig): McpFiber {
  return ctx.plugin(McpClient, config)
}
