/**
 * Parse and canonicalize grokbot MCP server settings. Pure.
 * @module @deepseek-ai/dsh-mcp-plugins/domain
 */

import type { Config as McpClientConfig } from '@deepseek-ai/dsh-mcp-client'

/** One user-authored MCP server row. */
export interface McpServerSpec {
  /** Unique `serverName` for `mcp__<serverName>__*` tool names. */
  serverName: string
  /** Transport. */
  transport: 'stdio' | 'streamable-http'
  /** stdio executable. */
  command: string
  /** stdio arguments. */
  args: string[]
  /** Extra env for stdio. */
  env: Record<string, string>
  /** stdio working directory. */
  cwd: string
  /** Streamable HTTP URL. */
  url: string
  /** Extra HTTP headers. */
  headers: Record<string, string>
  /** Per-server custom instructions (settings only in this phase). */
  instructions: string
}

/** Settings document. */
export interface McpPluginsSettings {
  /** Configured servers. */
  servers: McpServerSpec[]
}

/** Rejected settings. */
export class McpPluginsError extends Error {
  /**
   * @param message - why the document is invalid.
   */
  constructor(message: string) {
    super(message)
    this.name = 'McpPluginsError'
  }
}

const SERVER_NAME = /^[A-Za-z0-9_-]{1,32}$/

/** Empty settings. */
export const DEFAULT_MCP_PLUGINS: McpPluginsSettings = { servers: [] }

/**
 * Narrow unknown settings to a canonical document.
 * @param raw - settings value.
 * @returns canonical servers.
 */
export function parseMcpSettings(raw: unknown): McpPluginsSettings {
  if (raw === undefined || raw === null) return { servers: [] }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new McpPluginsError('grokbot-mcp settings must be an object')
  }
  const servers = (raw as { servers?: unknown }).servers
  if (servers === undefined) return { servers: [] }
  if (!Array.isArray(servers)) throw new McpPluginsError('servers must be an array')
  const parsed = servers.map(parseServer)
  const names = new Set<string>()
  for (const server of parsed) {
    if (names.has(server.serverName)) {
      throw new McpPluginsError(`duplicate serverName ${JSON.stringify(server.serverName)}`)
    }
    names.add(server.serverName)
  }
  return { servers: parsed }
}

/**
 * Build one mcp-client config. Startup failures stay soft so the host boots.
 * @param spec - canonical server.
 * @returns mcp-client config.
 */
export function toMcpClientConfig(spec: McpServerSpec): McpClientConfig {
  if (spec.transport === 'stdio') {
    return {
      transport: 'stdio',
      serverName: spec.serverName,
      command: spec.command,
      args: spec.args,
      env: spec.env,
      cwd: spec.cwd,
      toolCallTimeoutMs: 60_000,
      failOnStartupError: false,
    }
  }
  return {
    transport: 'streamable-http',
    serverName: spec.serverName,
    url: spec.url,
    headers: spec.headers,
    toolCallTimeoutMs: 60_000,
    failOnStartupError: false,
  }
}

/**
 * Stable identity of one live mcp-client mount.
 * @param spec - canonical server.
 * @returns comparison key.
 */
export function mcpMountKey(spec: McpServerSpec): string {
  return JSON.stringify(toMcpClientConfig(spec))
}

function parseServer(raw: unknown): McpServerSpec {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new McpPluginsError('each MCP server must be an object')
  }
  const record = raw as Record<string, unknown>
  if (typeof record.serverName !== 'string' || !SERVER_NAME.test(record.serverName)) {
    throw new McpPluginsError('serverName must match [A-Za-z0-9_-]{1,32}')
  }
  if (record.transport !== 'stdio' && record.transport !== 'streamable-http') {
    throw new McpPluginsError('transport must be stdio or streamable-http')
  }
  const spec: McpServerSpec = {
    serverName: record.serverName,
    transport: record.transport,
    command: '',
    args: [],
    env: {},
    cwd: '',
    url: '',
    headers: {},
    instructions: typeof record.instructions === 'string' ? record.instructions : '',
  }
  if (spec.transport === 'stdio') {
    if (typeof record.command !== 'string' || record.command.trim().length === 0) {
      throw new McpPluginsError(`stdio server ${JSON.stringify(spec.serverName)} needs a command`)
    }
    spec.command = record.command
    if (record.args !== undefined) {
      if (!Array.isArray(record.args) || !record.args.every(item => typeof item === 'string')) {
        throw new McpPluginsError('args must be an array of strings')
      }
      spec.args = record.args
    }
    if (record.env !== undefined) spec.env = stringDict(record.env, 'env')
    if (typeof record.cwd === 'string') spec.cwd = record.cwd
  } else {
    if (typeof record.url !== 'string' || record.url.trim().length === 0) {
      throw new McpPluginsError(`streamable-http server ${JSON.stringify(spec.serverName)} needs a url`)
    }
    spec.url = record.url
    if (record.headers !== undefined) spec.headers = stringDict(record.headers, 'headers')
  }
  return spec
}

function stringDict(raw: unknown, field: string): Record<string, string> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new McpPluginsError(`${field} must be an object of strings`)
  }
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== 'string') throw new McpPluginsError(`${field} values must be strings`)
    out[key] = value
  }
  return out
}
