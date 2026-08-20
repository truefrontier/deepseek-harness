# @deepseek-ai/dsh-client-ui-grokbot

[English](README.md) | 中文

Grokbot 浏览器半侧：用具名 Bot（搜索、钉住磁贴、钉住／隐藏／复制／删除、Bot actions → Edit Profile）和群聊（叠放成员色块、成员名预览，创建／打开像 Bot 一样绑定 Session）占据 `sidebar.workspaces`，用 Bot 或群组名称占据 `conversation.session.header`，在 `conversation.details.idle` 为 Bot 注册 Agent settings（name、title、job、description）、Watch computer 与按 Bot 的 routines（并打开 details 列），把 `settings.trigger` 改写成 Plugins，在 `sidebar.footer.action` 贡献头像行，贡献键为 `grokbot-auto-review`、`grokbot-mcp` 和 `grokbot-computer` 的插件卡片，并添加名为 `bots` 的 `@` 输入触发源。插件挂载期间会覆盖 `--dsw-*` 主题 token，并隐藏库存侧栏品牌与 New Session 控件。折叠切换保留，收起轨道显示面板图标。节点半侧的 `apply()` 为空，以便插件出现在 Host Loader 中；HTTP 由 grokbot 宿主包提供。

在本 fork 中，`zh` 与 `en` 词典的产品文案都是英文。样式使用 CSS modules 和 `--dsw-*` token，而不是 Tailwind。

## 模型体验

无，因为本包是浏览器侧 UI 层，不注册任何面向模型的内容。

#### KV Cache 影响

无；本包从不组装或发送提供方请求。

## 已知限制与暂缓事项

- **花名册状态通过同源 HTTP 轮询** — Bot 行没有实时 Host 推送。
- **每个 Bot 或群组绑定自己的会话** — 创建与打开都通过 `sessions.create` 铸造。不使用 `connectWorkspace`，因为它会复用工作区空白会话。打开 `sessionId` 为空或已被名册中另一行占用的 Bot 或群组时会重新铸造。
- **Agent settings 持久化 name、title、job 和 description** — job 与 description 在 `agent/session-start` 注入；头像仍是由名称生成的色块。
- **Bot 以外的连接器 `@` 源不在本包** — MCP 服务器名留在插件卡片上。
