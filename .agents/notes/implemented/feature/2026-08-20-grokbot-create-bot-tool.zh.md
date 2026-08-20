# Agent Note: Grokbot create_bot roster tool

Status: implemented

[English](2026-08-20-grokbot-create-bot-tool.md) | 中文

## Problem

grokbot Web UI 通过 Create new agent 创建具名 Bot，再通过 Edit Profile／Agent settings 填写 name、title、job 和 description。这些写入持久化在 `$DSH_HOME/storages/grokbot-roster.json`，并出现在 `sidebar.workspaces`。grokbot profile 仍从 `dsh-web-app` 继承 `subagent`。因此，让当前 Bot 添加 Rails specialist（或任何常设队友）会 spawn 一个嵌套 child，它永远不会成为花名册行，人类也就无法从列表打开它。

## Decision

当存在 `ctx.tools` 时，`@deepseek-ai/dsh-bot-roster` 注册 `create_bot`。一次调用通过 `ctx.bots.addBot` 写入 name 以及可选的 title、job 和 description，与 Create new agent 加上 Edit Profile 持久化的字段相同。新 Bot 出现在花名册上，`sessionId` 为空。从花名册打开它会铸造会话，与现有的空绑定路径一致。job 和 description 在该 Bot 下一次 `agent/session-start` 时注入。

grokbot 人设要求模型在人类要求添加以后能对话的队友、specialist 或 agent 时调用 `create_bot`，并说明嵌套 specialist 只留在当前聊天里。

`POST /grokbot/roster/bots` 本来就接受这些身份字段；UI 的创建表单仍只发送 name。

## Alternatives considered

**在 grokbot patch 中禁用 `subagent`。** 那样嵌套 specialist 就不再是唯一的「创建 agent」工具，但也会去掉并非常设队友的一次性委派工作。花名册工具加人设保留两条路径，并标明哪一条会出现在花名册上。

**在 `create_bot` 内铸造并切换 Session。** UI 里的 Create new agent 会这么做，但会在仍在对话的招聘 Bot 把当前会话抢走。空的 `sessionId` 保持当前聊天；第一次从花名册点击会重新铸造。

**再做一个 `update_bot` 工具，给已有行做 Edit Profile。** 一次写入全部四个字段就是招聘路径。之后的身份编辑仍走 `PATCH /grokbot/roster/bots/:id` 和 Agent settings 表单。

## Consequences

`create_bot` 不会打开新 Bot 的会话。嵌套 `subagent` child 仍然不会出现在花名册上。job 和 description 的变更仍只在该 Bot 下一次会话开始时生效，与 [Agent settings 编辑器](2026-08-20-grokbot-bot-profile-editor.md) 相同。

## Testing

`roster.spec.ts` 会执行带完整资料的 `create_bot` 以及只带 name 的调用，隐藏第一个 Bot 以便可见列表省略它，并拒绝空白 name。HTTP 套件会 POST title、job、description 和 avatar。`loader-composition.spec.ts` 通过真实 `cordis.yml` 启动 `create_bot`。`grokbot.spec.ts` 期望 grokbot 人设点名 `create_bot`。
