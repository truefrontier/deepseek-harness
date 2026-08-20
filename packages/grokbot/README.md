# grokbot/ — Grok Bot parity host plugins

English | [中文](README.zh.md)

Host plugins for the `grokbot` profile: named Bots, shared Agent Computer tools, Bot-owned routines, Auto Review, and settings-driven MCP servers. The browser half is [`dsh-client-ui-grokbot`](../client/ui-grokbot/README.md). The installable patch layer is [`dsh-bundle-grokbot`](../bundle/grokbot/README.md). The living phase list is the [parity roadmap](../../docs/grokbot-parity-roadmap.md).

| Package | ctx key | Role |
|---|---|---|
| [`bot-roster/`](bot-roster/README.md) | `ctx.bots` | Durable named Bots, `create_bot`, and 2–6-member groups (cap 50 combined) |
| [`computer-use/`](computer-use/README.md) | `ctx.computerUse` | `computer_use` tool, live PNG frame, Recover / Reset, human takeover |
| [`routines/`](routines/README.md) | `ctx.routines` | Bot-owned calendar `at` and interval `every` follow-ups while the host is up |
| [`auto-review/`](auto-review/README.md) | — | `tools/pre-execute` Require Approval vs Always Allow, plus local bash/pwsh gating |
| [`mcp-plugins/`](mcp-plugins/README.md) | — | Settings-driven `dsh-mcp-client` mounts under `grokbot-mcp` |

Group chats in this phase are roster groups, not experimental Agent Teams. Local `subprocess` and `fs-sandbox` stay disabled in the grokbot bundle so e2b owns `ctx.fs` / `ctx.subprocess`.
