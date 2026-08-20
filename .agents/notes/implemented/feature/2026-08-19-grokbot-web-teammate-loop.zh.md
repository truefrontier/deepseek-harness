# Agent Note: Grok Bot web teammate loop on DeepSeek Harness

Status: implemented

[English](2026-08-19-grokbot-web-teammate-loop.md) | 中文

## Problem

Grok Bot.app 是具名 Bot 产品：名册、共享计算机、computer-use、MCP／skill／routine、Auto Review 和群聊。库存 dsh web 是编程 agent 组合。fork 需要把那套队友循环做成插件和一个 profile，既不克隆 Electron asar，也不让发行组合包依赖私有的 experimental Agent Teams。

## Decision

Phase 1 以 `dsh --profile grokbot web` 交付。随附模板是 `dsh-base` + `dsh-web-app` + `@deepseek-ai/dsh-bundle-grokbot`。新的宿主包位于 [`packages/grokbot/`](../../../../packages/grokbot/README.md)。仍在演进的阶段清单是 [`docs/grokbot-parity-roadmap.md`](../../../../docs/grokbot-parity-roadmap.md)。

grokbot 组合包插入持久 e2b（[`dsh-e2b`](../../../../packages/e2b/e2b/README.md) 上的 `persist: true`）、`fs-e2b`、`subprocess-e2b`、schedule、bot-roster、computer-use、routines、auto-review、mcp-plugins，以及 `ui-grokbot` 客户端名册。它把系统提示词人设重述为共享计算机上的队友 Bot。它禁用本地 `subprocess`／`fs-sandbox`，让默认工具住在沙箱里，并禁用 `ui-workspace`，以便 `sidebar.workspaces` 列出 Bot。浏览器半侧通过侧栏 display token 隐藏库存品牌与 New Session 控件，保留折叠切换（收起轨道上显示面板图标），并为闲置的 Agent settings／Watch／Routines 检查器打开 details 列。

`ctx.bots` 把具名 Bot 和 2–6 名成员的 group 持久化到 `$DSH_HOME/storages/grokbot-roster.json`，合计上限 50。复制会拷贝身份而不拷贝会话。隐藏不会暂停 routine。删除去掉该 Bot 的 session id 与 routine，而不是共享计算机。`agent/session-start` 把 job／description 作为插件 instructions 注入。模型通过 `create_bot` 创建花名册 Bot；嵌套 specialist 永远不会成为花名册行。

computer-use 是一个对着可注入桌面句柄的 `computer_use` 工具（screenshot、click、type、scroll、wait）。接管会暂停这些工具，并在 `GET /grokbot/computer/frame` 上提供 PNG 帧，而不把按键追加进会话日志。

Auto Review 规则持久化在 `grokbot-auto-review` 设置命名空间下。Require Approval 优先于 Always Allow。当组合了本地 `bash`／`pwsh` 工具时，`localToolPermission`（`never`／`ask`／`always`）约束这些名称。

MCP 服务器持久化在 `grokbot-mcp` 下，并挂载 `dsh-mcp-client` 实例。experimental `@deepseek-ai/dsh-experimental-agent-team` 不是 grokbot 组合包依赖；群聊是名册中的 group。

## Alternatives considered

- **为视觉对等而克隆 Electron／asar** — 产品事实来源是已安装应用与公开文档；复制 asar 不在产品范围内。
- **让 grokbot 组合包依赖 experimental Agent Teams** — 发行成员不得引用 `packages/experimental/*`；因此 group 放在 `ctx.bots` 上。
- **第二个 `ctx.e2b` 包（`dsh-e2b-persistent`）** — 同一 Context 键的两个所有者会冲突 TypeScript 合并与 Loader 身份；persist／重连属于现有沙箱所有者。
- **替换整个 web 客户端** — 先能力后外壳；grokbot 重样式 token，用聊天列表名册占用 `sidebar.workspaces`，并用 Agent settings、Watch computer 加 Routines 占用 `conversation.details.idle`，而不是 fork `ui-sidebar`。

## Consequences

`dsh --profile grokbot web` 是盒内获得此组合的唯一方式。合盖常开、持久记忆、示范教学和原生应用仍是路线图上的后续阶段。没有 `E2B_API_KEY` 的操作者在 `persist` 为 true 时仍能启动 grokbot profile；在密钥存在之前，`getSandbox()` 与 `computer_use` 会失败。
