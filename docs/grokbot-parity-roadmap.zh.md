# Grok Bot 对等路线图

[English](grokbot-parity-roadmap.md) | 中文

本 fork 的 Phase 1 表面是 `dsh --profile grokbot web`。后续阶段解锁 Phase 1 做不到的工作。精益规则：**先能力，后外壳。** 在前一阶段的验收线成立之前，不要开始后一阶段。

```mermaid
flowchart LR
  p1[P1 web teammate loop]
  p2[P2 always-on host]
  p3[P3 memory teach collab]
  p4[P4 desktop app]
  p5[P5 iOS]
  p6[P6 platform admin]
  p1 --> p2 --> p3 --> p4 --> p5 --> p6
```

## Phase 1 — Web 队友循环（当前）

**你能做的工作：** 创建具名 Bot，在浏览器里把工作交给它们，看着它们使用共享的持久计算机，挂上 MCP／skill，批准有风险的动作，并在 `dsh` 运行期间执行一条定时 routine。

**交付：** fork + `grokbot` profile；Bot 名册；持久 e2b 计算机；最小 computer-use + 接管；MCP Plugins + `/` skill + Bot 所属 routine；Auto Review；群聊；web UI 重样式；本路线图。

**验收：** 两个 Bot、一个 MCP 服务器、Watch computer、一次批准、一条 routine — 不使用 Grok Bot.app。

Phase 1 勾选：

- [x] 带 `upstream` 的 `truefrontier/deepseek-harness` fork 与本路线图
- [x] `dsh --profile grokbot web` 模板（`dsh-base` + `dsh-web-app` + `dsh-bundle-grokbot`）
- [x] 具名 Bot（`ctx.bots`）：钉选、隐藏、无历史复制、50 上限、人设来自 job／description
- [x] 持久共享 e2b 计算机（`dsh-e2b` 的 `persist`）以及 Recover／Reset
- [x] 针对 e2b 桌面的 `computer_use` screenshot／click／type／scroll／wait
- [x] 不把键入的密钥写入会话日志的人工接管
- [x] MCP Plugins 设置、`@` Bot／连接器源、按 Bot 的 `/` skill
- [x] Bot 所属 routine（日历 `at` + 星期、每 Bot 上限 50、最近 20 次运行）
- [x] Auto Review 的 Require Approval 与 Always Allow（Require 优先）
- [x] 2–6 个 Bot 的群聊（Bot 名册中的 group；不是 experimental Agent Teams）
- [x] Grok 风格的 grokbot web 名册与设置卡片

**本阶段如实存在的约束**

- Cordis agent 循环留在宿主 `dsh` 进程中。e2b 只迁移文件系统与进程。
- Routine 仅在 `dsh web` 运行时触发。
- 未设置 `persist: true` 的库存 e2b 仍会在超时或释放时删除沙箱。
- 群聊是带共享会话的 Bot 名册 group。experimental Agent Teams 不能作为发行组合包依赖。
- 库存批准缝仍是 `ask`／`never`；本阶段在 `tools/pre-execute` 上增加已保存的 Always Allow／Require 规则。
- 事件触发的 routine（Slack／GitHub MCP）等到 Phase 3。

## Phase 2 — 常开宿主

**你能做的工作：** 合上笔记本。Bot 继续轮转，routine 会触发，e2b 计算机保持登录。

**交付：** 常开机器上的无头 `dsh` 监督进程；作为瘦客户端的本地 web UI；无需实时浏览器 Session 的 routine 投递；宿主重启后仍能恢复的沙箱 pause／resume；可选的长时间离开后暂停 routine 提示。

**尚未：** Electron、iOS、示范教学。

## Phase 3 — 记忆、教学、协作打磨

**你能做的工作：** Bot 跨周记住角色；你只示范一次浏览器工作流；群组工作看起来像在给队友发消息。

**交付：** 持久的每 Bot 记忆；教一项任务的录制；线程、反应、回复；命令面板／跨会话搜索；MCP 事件触发的 routine；`@everyone`；仍阻碍对等的 Agent-team 限制（重命名、删除成员、名称复用、嵌套团队）。

**尚未：** 原生应用、marketplace OAuth 目录、计费。

## Phase 4 — 桌面应用

**你能做的工作：** 安装 macOS 应用、程序坞徽标、操作系统通知、与 Settings → Execution on Local Computer 匹配的本地执行策略、自动更新。

**交付：** 包住 grokbot web UI 的 Electron 或 Tauri 外壳；`grokbot://` URL scheme；操作系统通知；本地执行守护进程；macOS 稳定后再做 Windows。

**尚未：** iOS、Cursor SSO、Team Setup。

## Phase 5 — iOS 伴侣

**你能做的工作：** 在 iPhone 上使用同一批 Bot 与线程；批准／拒绝；Bot 需要你时推送。

**交付：** 对着 Phase 2 宿主的 iOS 客户端；New Group Chat；通知权限；推送投递。设备上没有第二套 agent 循环。

## Phase 6 — 平台／管理

**你能做的工作：** 其余属于产品、而非 Cursor 锁定的 Settings。

**仅在仍然缺失时交付：** 连接器 Marketplace；Team Setup；跨桌面的 Auto Review 同步；出口隧道；WebAuthn 代理；MCP box 服务器；仅在我们计量时提供用量／计费 UI；可选的非 Cursor 身份。

## 永不／不在产品范围内

- 复制或逆向 Grok Bot.app asar
- 重命名全部 `@deepseek-ai` 包
- 把 Cursor 的云虚拟机、SSO 或隐私模式合约宣称为我们的
- 嵌套的「Bot 即安全边界」（所有 Bot 共享一台计算机）
- Linux 桌面（Grok Bot 没有）

## 延后清单

- **P2：** 合盖后的轮转；没有实时浏览器 Session 的 routine；宿主重连到已暂停的 e2b；长时间离开后暂停 routine
- **P3：** 示范教学；分层／持久 Bot 记忆；线程；反应；回复；命令面板；跨会话搜索；MCP 事件触发；`@everyone`；群组图片交接；队友重命名／删除；嵌套团队；自动释放任务所有者
- **P4：** macOS .app；自动更新；程序坞／操作系统通知；URL scheme；窗口状态；本地执行守护进程；双计算机抖动钉选；Windows .exe
- **P5：** iOS 应用；iOS 推送；iPhone 群聊外壳
- **P6：** OAuth 连接器 marketplace；Team Setup；跨桌面 Auto Review 同步；出口隧道；WebAuthn 代理；MCP box 服务器；用量／计费；非 Cursor 身份
- **不做：** asar 克隆；Cursor 账户／隐私／Legacy Privacy Mode；把 Bot 当作隔离；Linux 桌面
