# @deepseek-ai/dsh-mcp-plugins

English | [中文](README.zh.md)

Settings-driven MCP server roster for the grokbot profile. Namespace `grokbot-mcp` stores stdio and streamable-http rows (`serverName` `/^[A-Za-z0-9_-]{1,32}$/`, unique). Each row mounts one [`dsh-mcp-client`](../../mcp/mcp-client/README.md) fiber with `failOnStartupError: false` so a missing server cannot block grokbot boot. Changing a row's mount key replaces the fiber; dropping a name disposes it.

Per-server `instructions` persist on the settings document in this phase and are not injected into the model.

## Model Experience

Indirectly, through each mounted dsh-mcp-client instance, which owns discovered tool schemas, names, and results.

#### KV Cache effect

No direct invalidation from this package; adding or dropping a server replaces the child client's tool set and that child's README owns the cache effect.

## Known Limitations and Deferred Work

- **Custom instructions are storage-only** — they do not become a prompt section in this phase.
- **There is no OAuth connector marketplace** — operators paste stdio commands or HTTP URLs.
- **Startup failures stay soft** — a dead server does not fail Loader; its tools are simply absent until the row is fixed.
