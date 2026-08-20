# @deepseek-ai/dsh-bot-roster

[English](README.md) | 中文

grokbot profile 的持久具名 Bot 与 2–6 人群聊（`ctx.bots`）。每个 Bot 或群组可绑定一个 Session。合计占用上限为 50。持久化路径默认为 `$DSH_HOME/storages/grokbot-roster.json`。复制只拷贝身份，不含会话历史。隐藏会把 Bot 移出默认列表，并不会暂停 routines。删除会丢掉该 Bot 的会话绑定与群组成员身份，而不是共享计算机。

HTTP 位于 `/grokbot/roster`：`GET /` 快照；`POST /bots`（name 以及可选的 title、job、description、avatar）；`PATCH|DELETE /bots/:id`；`POST /bots/:id/duplicate`；`POST /groups`；`PATCH|DELETE /groups/:id`。

当存在 `ctx.tools` 时，本包注册 `create_bot`，让模型能一次写入具名队友的 name、title、job 和 description。新 Bot 会出现在花名册上，`sessionId` 为空；从花名册打开它才会铸造会话。其他工具产生的嵌套 specialist 永远不会成为花名册行。

在 `agent/session-start` 时，已绑定会话会收到一条插件用户消息（`source.plugin` 为 `bot-roster`，`form` 为 `instructions`），由 Bot 的 name/job/description 或群组标题加每位成员的段落构成。

## 模型体验

### 会话开始时的 Bot 人设

#### 模型看到的内容

当启动中的 Agent id 匹配某个 Bot 或群组的 `sessionId` 时，`agent.inject()` 会追加一条用户消息。Bot 为 `You are ${name}.`，外加可选的 `Job:` 与描述行。群组会话先给出导语，再跟每位成员的 Bot 段落。

##### 群组导语

```markdown
This is a group chat titled ${group.title}. Address teammates by name. Members:
```

#### Token 影响

每个匹配的会话启动注入一条用户消息，长度等于该 Bot 或群组的说明文本。未绑定会话不会从本包收到任何内容。

#### KV Cache 影响

注入的消息在启动后进入会话历史。后续回合追加在其后；以后可能丢掉或摘要它的是压缩（compaction），不是本包。

### `create_bot`

#### 模型看到的内容

名为 `create_bot` 的原生工具，必填 `name`，可选 `title`、`job` 和 `description`。每次成功调用返回 `{ result }`，渲染为一行文本，写出新 Bot 以及可见花名册。

##### 工具描述

```markdown
Create a named teammate Bot on the roster the human uses to open conversations. Set name, title, job, and description in one call. Use this when the human asks to add, hire, or create a teammate, specialist, or agent they can talk to later. Do not delegate that request to a nested specialist: nested specialists stay inside this chat and never appear on the roster.
```

#### Token 影响

`ctx.tools` 挂载期间一份工具 schema，外加每次调用一行短结果。持久化文件不会复制进会话事件。

#### KV Cache 影响

只要工具 schema 不变，前缀就保持稳定。每次调用把参数和确认行追加在可复用前缀之后。创建 Bot 不会改写 schema。

## 已知限制与暂缓事项

- **群组是花名册记录，不是 Agent Teams** — 本包没有 mailbox、嵌套团队或 `@everyone` 路由。
- **人设只在会话开始时注入** — 编辑仍在运行的 Bot 的 job 不会改写已经注入的消息。
- **create_bot 不会铸造或切换 Session** — 新 Bot 出现在花名册上，`sessionId` 为空；从花名册打开它才会铸造会话。
- **损坏的持久化文件会变成空花名册** — `parseRoster` 对损坏 JSON 不会明确失败。
