# @deepseek-ai/dsh-routines

[English](README.md) | 中文

grokbot profile 的 Bot 所属 routines（`ctx.routines`）。每条 routine 保存所属 Bot id、标题、prompt、时区标签，以及日历 `at`（星期／小时／分钟）或间隔 `every`（秒）。每个 Bot 上限 50 条；保留最近 20 次运行。持久化路径默认为 `$DSH_HOME/storages/grokbot-routines.json`。本进程运行期间由宿主 `setTimeout` 触发。没有活体 Agent 的试运行或定时器会记录 `skipped` / `no-agent`。活体 Agent 通过 `agent.followup()` 收到作为插件通知的 prompt。

HTTP 位于 `/grokbot/routines`：`GET /`；`POST /`；`POST /:id/run|enable|disable`；`DELETE /:id`。

## 模型体验

间接地，通过复用该 Bot 活体会话的普通插件后续用户消息；该会话的 prompt、工具与历史仍属于为它组合的插件。

#### KV Cache 影响

每次投递的后续消息把一条用户消息追加在活体会话可复用前缀之后。跳过的运行只写宿主状态，不触及模型请求。

## 已知限制与暂缓事项

- **定时器随宿主进程结束** — 合上笔记本后的投递属于后续路线图阶段。
- **`at` 延迟使用宿主本地时区** — 已存储的 IANA `timezone` 字段不会作用于 `delayUntilNext`。
- **skip-no-agent 不是重试队列** — 下一次已武装的触发会再试；错过的窗口不会补成风暴。
