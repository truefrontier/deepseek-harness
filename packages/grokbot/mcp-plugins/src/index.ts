/**
 * Settings-driven MCP plugin roster: each `grokbot-mcp` server row mounts
 * one `@deepseek-ai/dsh-mcp-client` instance.
 * @module @deepseek-ai/dsh-mcp-plugins
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { installSettingsSection, settingsNamespace } from '@deepseek-ai/dsh-settings'
import type { LiveMcpMount } from './sync.ts'
import { parseMcpSettings, type McpPluginsSettings } from './domain.ts'
import { syncMcpServers } from './sync.ts'

export {
  DEFAULT_MCP_PLUGINS, McpPluginsError, mcpMountKey, parseMcpSettings, toMcpClientConfig,
} from './domain.ts'
export type { McpPluginsSettings, McpServerSpec } from './domain.ts'
export { syncMcpServers } from './sync.ts'
export { mountMcpServer } from './mount.ts'

/** Settings namespace paired with the grokbot Plugins card. */
export const MCP_PLUGINS_NAMESPACE = settingsNamespace('grokbot-mcp')

/** Cordis plugin name. */
export const name = 'mcp-plugins'
/** MCP client instances register tools. */
export const inject = ['tools']

/** Entry configuration (composition defaults). */
export interface Config {
  /** Initial server list. */
  servers: McpPluginsSettings['servers']
}

const ServerSchema = z.object({
  serverName: z.string().required(),
  transport: z.union([z.const('stdio'), z.const('streamable-http')]).required(),
  command: z.string().default(''),
  args: z.array(String).default([]),
  env: z.dict(String).default({}),
  cwd: z.string().default(''),
  url: z.string().default(''),
  headers: z.dict(String).default({}),
  instructions: z.string().default(''),
})

export const Config: z<Config> = z.object({
  servers: z.array(ServerSchema).default([]),
})

const SettingsSchema: z<McpPluginsSettings> = z.object({
  servers: z.array(ServerSchema).default([]),
})

/**
 * Register the settings namespace and keep mcp-client fibers in sync.
 * @param ctx - host context with tools.
 * @param config - composition defaults.
 */
export function apply(ctx: Context, config: Config): void {
  let source = (): McpPluginsSettings => parseMcpSettings({
    servers: config.servers,
  })
  const live = new Map<string, LiveMcpMount>()
  const remount = (): Promise<void> => syncMcpServers(ctx, source().servers, live)
  installSettingsSection(ctx, MCP_PLUGINS_NAMESPACE, SettingsSchema, source(), {
    validate: (value) => { parseMcpSettings(value) },
    setSource: (current) => { source = () => parseMcpSettings(current()) },
    onChange: () => { void remount() },
  })
  ctx.effect(() => () => {
    for (const mount of live.values()) void mount.fiber.dispose()
    live.clear()
  }, 'mcp-plugins fibers')
  void remount()
}
