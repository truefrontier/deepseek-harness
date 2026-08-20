import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MCP_PLUGINS, McpPluginsError, mcpMountKey, parseMcpSettings, toMcpClientConfig,
} from '../src/domain.ts'

describe('mcp-plugins domain', () => {
  it('parses stdio and HTTP servers and rejects duplicates and bad rows', () => {
    expect(parseMcpSettings(undefined)).toEqual(DEFAULT_MCP_PLUGINS)
    expect(parseMcpSettings(null)).toEqual(DEFAULT_MCP_PLUGINS)
    expect(parseMcpSettings({})).toEqual({ servers: [] })
    const stdio = parseMcpSettings({
      servers: [{
        serverName: 'fs',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', 'server'],
        env: { A: '1' },
        cwd: '/tmp',
        instructions: 'Be careful',
      }],
    })
    expect(stdio.servers[0]?.command).toBe('npx')
    expect(toMcpClientConfig(stdio.servers[0]!).failOnStartupError).toBe(false)
    expect(toMcpClientConfig(stdio.servers[0]!).transport).toBe('stdio')
    const http = parseMcpSettings({
      servers: [{ serverName: 'remote', transport: 'streamable-http', url: 'https://example.test/mcp', headers: { k: 'v' } }],
    })
    const httpBare = parseMcpSettings({
      servers: [{ serverName: 'remote2', transport: 'streamable-http', url: 'https://example.test/mcp' }],
    })
    expect(httpBare.servers[0]?.headers).toEqual({})
    expect(mcpMountKey(stdio.servers[0]!)).not.toBe(mcpMountKey(http.servers[0]!))
    expect(() => parseMcpSettings([])).toThrow(McpPluginsError)
    expect(() => parseMcpSettings({ servers: {} })).toThrow(/array/)
    expect(() => parseMcpSettings({ servers: [null] })).toThrow(/object/)
    expect(() => parseMcpSettings({ servers: [{ serverName: 'bad name', transport: 'stdio', command: 'x' }] }))
      .toThrow(/serverName/)
    expect(() => parseMcpSettings({ servers: [{ serverName: 'x', transport: 'other' }] })).toThrow(/transport/)
    expect(() => parseMcpSettings({ servers: [{ serverName: 'x', transport: 'stdio' }] })).toThrow(/command/)
    expect(() => parseMcpSettings({ servers: [{ serverName: 'x', transport: 'stdio', command: 'c', args: [1] }] }))
      .toThrow(/args/)
    expect(() => parseMcpSettings({ servers: [{ serverName: 'x', transport: 'stdio', command: 'c', env: 1 }] }))
      .toThrow(/env/)
    expect(() => parseMcpSettings({ servers: [{ serverName: 'x', transport: 'stdio', command: 'c', env: { a: 1 } }] }))
      .toThrow(/strings/)
    expect(() => parseMcpSettings({ servers: [{ serverName: 'x', transport: 'streamable-http' }] })).toThrow(/url/)
    expect(() => parseMcpSettings({ servers: [{ serverName: 'x', transport: 'streamable-http', url: 'u', headers: [] }] }))
      .toThrow(/headers/)
    expect(() => parseMcpSettings({
      servers: [
        { serverName: 'dup', transport: 'stdio', command: 'a' },
        { serverName: 'dup', transport: 'stdio', command: 'b' },
      ],
    })).toThrow(/duplicate/)
  })
})
