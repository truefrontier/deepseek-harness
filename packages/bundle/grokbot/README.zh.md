# `@deepseek-ai/dsh-bundle-grokbot`

[English](README.md) | 中文

grokbot profile 组合包。[`cordis.patch.yml`](cordis.patch.yml) 叠在 [`dsh-base`](../base/README.md) 与 [`dsh-web-app`](../web-app/README.md) 之上：它把编码人设改写为共享 `/workspace` 上的队友 Bot，禁用本地 `subprocess` / `fs-sandbox` / `ui-workspace`，并插入持久 e2b（`persist: true`、`cwd: /home/user/workspace`、`timeoutMs: 3600000`）、`fs-e2b`、`subprocess-e2b`、`time-context`、`schedule`、bot-roster、computer-use、routines、auto-review、mcp-plugins 以及 [`dsh-client-ui-grokbot`](../../client/ui-grokbot/README.md)。用 `dsh --profile grokbot` 启动。各阶段清单见[对等路线图](../../../docs/grokbot-parity-roadmap.md)。

本包不附带运行时粘合插件；其实体是 patch 列表。具名插入行都是依赖，以便 `healProfilesModuleFallback` 能从 dsh 安装目录解析它们。实验性 Agent Teams 不是依赖；群聊是花名册群组。

## 模型体验

间接地，通过插入的宿主配置行（e2b、bot-roster、computer-use、routines、auto-review、mcp-plugins 和 ui-grokbot），每一行由对应包拥有其面向模型的注册。

#### KV Cache 影响

不会直接失效；本包自身不贡献请求 token。

## 已知限制与暂缓事项

- **agent（智能体）循环仍留在宿主进程** — e2b 只迁移文件系统与进程。合上笔记本仍继续运行属于后续路线图阶段。
- **routines 仅在本宿主运行时触发** — 关闭 `dsh` 进程后不会投递日历后续消息。
- **E2B 超时仍会杀掉已持久沙箱** — `persist` 在宿主释放后可以重连；`timeoutMs` 到期仍会删除远程虚拟机。
