# grokbot/ — Grok Bot 对等宿主插件

[English](README.md) | 中文

`grokbot` profile 的宿主插件：具名 Bot、共享 Agent Computer 工具、Bot 所属 routines、Auto Review，以及由设置驱动的 MCP 服务器。浏览器半侧是 [`dsh-client-ui-grokbot`](../client/ui-grokbot/README.md)。可安装的 patch 层是 [`dsh-bundle-grokbot`](../bundle/grokbot/README.md)。各阶段清单见[对等路线图](../../docs/grokbot-parity-roadmap.md)。

| 包 | ctx 键 | 职责 |
|---|---|---|
| [`bot-roster/`](bot-roster/README.md) | `ctx.bots` | 持久的具名 Bot、`create_bot`，以及 2–6 人群组（合计上限 50） |
| [`computer-use/`](computer-use/README.md) | `ctx.computerUse` | `computer_use` 工具、实时 PNG 画面、Recover / Reset、人工接管 |
| [`routines/`](routines/README.md) | `ctx.routines` | 宿主运行期间由 Bot 拥有的日历 `at` 与间隔 `every` 后续消息 |
| [`auto-review/`](auto-review/README.md) | — | `tools/pre-execute` 上的 Require Approval 与 Always Allow，外加本地 bash/pwsh 门控 |
| [`mcp-plugins/`](mcp-plugins/README.md) | — | 在 `grokbot-mcp` 下按设置挂载 `dsh-mcp-client` |

本阶段的群聊是花名册群组，不是实验性 Agent Teams。grokbot 组合包会禁用本地 `subprocess` 和 `fs-sandbox`，使 e2b 拥有 `ctx.fs` / `ctx.subprocess`。
