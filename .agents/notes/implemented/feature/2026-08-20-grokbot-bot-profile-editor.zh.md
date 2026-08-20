# Agent Note: Grokbot Agent settings 编辑器

Status: implemented

[English](2026-08-20-grokbot-bot-profile-editor.md) | 中文

## Problem

具名 Bot 会持久化 name、title、job 和 description，并且 `agent/session-start` 会把 job 与 description 作为插件 instructions 注入，但 grokbot web UI 创建 Bot 时只收一个名称。创建之后没有办法查看或更新另一个 Bot 的身份，名册也就无法承载稳定职责。

## Decision

闲置 details 列为最近从名册打开的 Bot（否则为当前会话绑定的 Bot）显示 Agent settings：name、title、job 和 description，通过 `PATCH /grokbot/roster/bots/:id` 保存。Bot actions 包含 **Edit Profile**，会打开该 Bot 以及 details 列。选择侧栏中的另一个 Bot 会切换表单，因为编辑器在 `bot.id` 上重新挂载。头像仍是由名称生成的色块。

绑定 Bot 时一律用 `sessions.create` 铸造对话。`workspaces.connectWorkspace` 会复用工作区空白会话，因此每个新 Bot 都会共用 Studio 的 transcript，Agent settings 也会一直解析到 Studio。打开 `sessionId` 为空或已被另一个 Bot 占用的 Bot 时会重新铸造。

## Alternatives considered

**只由溢出菜单拥有的模态框。** 它可以在不切换对话的情况下编辑 Bot，但 conversation details 才是单个 Bot 设置的产品归属，而且检查器已经对每个当前会话打开。

**在失焦时保存每个字段。** 打字反馈更快，同时每次停顿都会 PATCH，并与名册轮询竞态、覆盖进行中的编辑。显式 Save 把四个字段一起写入。

## Consequences

job 与 description 的变更影响该 Bot 会话下一次 `agent/session-start`，而不是已经注入的当前回合 instructions。title 是名册外壳；模型看到的是 job 和 description。

## Testing

`bot-roster.client.spec.tsx` 点击 Edit Profile，并期望 `openBot` 加上 `openDetails`。`ui.client.spec.tsx` 保存四个字段、忽略空白名称，并在两行共用会话时优先名册选中的 Bot。`roster-api.client.spec.ts` 覆盖 `pickBot`。`browser-plugin.client.spec.ts` 驱动检查器的 `updateBot` inject，并期望在创建、空绑定、以及共用 `sessionId` 时调用 `sessions.create`。
