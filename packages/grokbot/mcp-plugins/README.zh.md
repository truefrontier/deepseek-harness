# @deepseek-ai/dsh-mcp-plugins

[English](README.md) | 中文

grokbot profile 由设置驱动的 MCP 服务器花名册。命名空间 `grokbot-mcp` 保存 stdio 与 streamable-http 行（`serverName` 为 `/^[A-Za-z0-9_-]{1,32}$/`，且唯一）。每一行挂载一个 [`dsh-mcp-client`](../../mcp/mcp-client/README.md) fiber，并设置 `failOnStartupError: false`，使缺失的服务器不能挡住 grokbot 启动。更改一行的挂载键会替换 fiber；去掉一个名字会将其 dispose（资源释放）。

每服务器的 `instructions` 在本阶段只持久化在设置文档中，不会注入模型。

## 模型体验

间接地，通过每个已挂载的 dsh-mcp-client 实例，由它拥有已发现的工具 schema、名称和结果。

#### KV Cache 影响

本包不会直接失效；增加或去掉服务器会替换子客户端的工具集，缓存影响由该子包的 README 负责。

## 已知限制与暂缓事项

- **自定义说明只用于存储** — 本阶段它们不会变成 prompt 分区。
- **没有 OAuth 连接器市场** — 操作者粘贴 stdio 命令或 HTTP URL。
- **启动失败保持软失败** — 死掉的服务器不会让 Loader 失败；在修好该行之前，它的工具只是不存在。
