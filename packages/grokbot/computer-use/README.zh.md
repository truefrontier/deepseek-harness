# @deepseek-ai/dsh-computer-use

[English](README.md) | 中文

共享 Agent Computer 桌面控制（`ctx.computerUse`）。注册一个 `computer_use` 工具（screenshot、click、type、scroll、wait），作用在可注入的桌面句柄上。默认句柄用 `screenshot()` 和 `xdotool` 命令驱动 e2b 沙箱。人工接管（`takeover === true`）会拒绝工具执行，同时 `GET /grokbot/computer/frame` 仍提供最近一张 PNG。不得把已键入的秘密当作 `type` 文本发送；模型会被要求请人类接管。

HTTP 位于 `/grokbot/computer`：`GET /frame`（PNG，`cache-control: no-store`）；`POST /takeover` `{active}`；`POST /recover` 与 `POST /reset` 在存在该服务时转发给 `ctx.e2b`。设置命名空间 `grokbot-computer` 保存预留的 `template` 字段。

工具结果是一行确认。截图像素不进入会话日志；实时画面由 Watch computer 界面展示。

## 模型体验

### `computer_use`

#### 模型看到的内容

名为 `computer_use` 的原生工具，动作枚举为 `screenshot`、`click`、`type`、`scroll` 和 `wait`。描述禁止键入密码或 2FA 验证码。每次成功调用返回 `{ result }`，渲染为一行文本（PNG 头有效时含截图尺寸；`type` 只报字符数，绝不回显键入字符串）。

##### 工具描述

```markdown
Control the shared Agent Computer desktop. Actions: screenshot, click, type, scroll, wait. Do not type passwords or 2FA codes — ask the human to take over.
```

#### Token 影响

插件挂载期间一份工具 schema，外加每次调用一行短结果。截图字节不会复制进会话事件。

#### KV Cache 影响

只要工具 schema 不变，前缀就保持稳定。每次调用把参数和确认行追加在可复用前缀之后。接管不会改写 schema；它会在 execute 路径上明确失败。

## 已知限制与暂缓事项

- **默认桌面是 e2b + xdotool** — 没有笔记本上的 Playwright 路径，也没有操作系统级无障碍树。
- **接管不会从浏览器流式传输 HID** — 人类在聊天外对着实时画面完成 2FA；本包只暂停模型输入。
- **E2B 超时仍会删除虚拟机** — Recover 重连已持久 id；Reset 创建新沙箱。暂停／离开保留属于后续阶段。
