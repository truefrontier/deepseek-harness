# @deepseek-ai/dsh-auto-review

[English](README.md) | 中文

grokbot profile 在 `tools/pre-execute` 上的 Auto Review。已保存规则按工具名匹配（精确或单个 `*` glob）。`require` 会请求批准；`always-allow` 为该次调用跳过瀑布流的其余部分。两者同时匹配时 Require 优先。设置命名空间 `grokbot-auto-review` 还保存本地 `bash` 与 `pwsh` 工具名的 `localToolPermission`（`never` / `ask` / `always`）。

本包不注册面向模型的 schema。决策是现有工具管线上的 `allow`、`ask` 或 `deny`。

## 模型体验

无，因为本包只返回执行前的 allow、ask 或 deny 决策，不注册 prompt、schema 或工具结果。

#### KV Cache 影响

不会直接失效；本包不贡献请求 token。

## 已知限制与暂缓事项

- **规则是宿主本地设置** — 它们不会在多台桌面之间同步。
- **本地执行门控按工具名** — 只有 `bash` 和 `pwsh` 遵守 `localToolPermission`；其他执行器不受影响。
- **Always Allow 不是库存批准词表** — 它是本瀑布流的短路，不是新的 `ctx.approval` 枚举。
