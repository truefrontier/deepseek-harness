# Agent Note: Grokbot 群聊作为侧栏行

Status: implemented

[English](2026-08-20-grokbot-group-sidebar-rows.md) | 中文

## Problem

grokbot 名册会持久化 2–6 名成员的群组，+ 菜单也会 POST 它们，但侧栏把群组画成带 × 的禁用 Bot 色块。创建不会铸造 Session，该行不是对话，收起轨道也省略群组。从产品上看，创建群组并没有在 agent 列表里加上群聊。

## Decision

群组是一等侧栏对话。创建与打开通过 `sessions.create` 和 `PATCH /grokbot/roster/groups/:id` 绑定，方式与 Bot 相同；当 `sessionId` 为空或已被另一个 Bot 或群组占用时会重新铸造。该行是叠放成员的 `GroupMark`（共享底衬上重叠的 Bot 色块，超过三个名称时显示 +N），带群组名和成员名预览。点击会打开该 Session。收起轨道显示同一标记。会话标题栏使用 `GroupMark` 加上群组名；Agent settings 与 routines 仍只属于 Bot。

`pickConversation` 先解析名册上选中的 id，再解析绑定到当前 Session 的行，然后是任意已绑定 Bot，最后是任意已绑定群组。

## Alternatives considered

**保留禁用的 Bot 色块行，只接通 `createGroup`。** 创建会持久化记录，但列表仍像坏掉的 Bot，也无法打开群聊。

**按群组名复用 `BotMark`。** 单个色块无法表明多个 Bot 共用这场对话；叠放底衬才是区分标记。

**把群组画在单独的 “Group chats” 分区。** 侧栏是一份 agent 列表；按最近活动排序会把新绑定的群组放在 Bot 中间，而不是堆在底部。

## Consequences

群聊是一场带 `groupInstructions`（在 `agent/session-start`）的 Session，不是 experimental Agent Teams。打开群组时，details 列隐藏 Agent settings 和按 Bot 的 routines；Watch computer 仍框住共享桌面。

## Testing

`bot-roster.client.spec.tsx` 提交 New group、点击 Pair 行（`openGroup`）、显示成员名和 +1，并从收起轨道打开该群组。`browser-plugin.client.spec.ts` 期望在创建时以及群组 `sessionId` 为空或被共用时调用 `sessions.create`，并在群组已拥有私有 Session 时调用 `sessions.open`。`roster-api.client.spec.ts` 覆盖 `patchGroup`、`pickConversation` 和 `memberBots`。`ui.client.spec.tsx` 为群组标题栏命名，并在选中群组时隐藏 Agent settings。
