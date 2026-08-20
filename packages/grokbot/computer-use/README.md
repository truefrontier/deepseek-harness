# @deepseek-ai/dsh-computer-use

English | [中文](README.zh.md)

Shared Agent Computer desktop control (`ctx.computerUse`). Registers one `computer_use` tool (screenshot, click, type, scroll, wait) against an injectable desktop handle. The default handle drives the e2b sandbox with `screenshot()` and `xdotool` commands. Human takeover (`takeover === true`) refuses tool execution while `GET /grokbot/computer/frame` still serves the last PNG. Typed secrets must not be sent as `type` text; the model is told to ask the human to take over.

HTTP under `/grokbot/computer`: `GET /frame` (PNG, `cache-control: no-store`); `POST /takeover` `{active}`; `POST /recover` and `POST /reset` forward to `ctx.e2b` when that service is present. Settings namespace `grokbot-computer` stores a reserved `template` field.

Tool results are one-line acknowledgements. Screenshot pixels stay off the session log; the live frame is the Watch computer surface.

## Model Experience

### `computer_use`

#### What the model sees

A native tool named `computer_use` with enum actions `screenshot`, `click`, `type`, `scroll`, and `wait`. The description forbids typing passwords or 2FA codes. Each successful call returns `{ result }` rendered as one text line (screenshot size when the PNG header is valid; character count for `type`, never the typed string).

##### Tool description

```markdown
Control the shared Agent Computer desktop. Actions: screenshot, click, type, scroll, wait. Do not type passwords or 2FA codes — ask the human to take over.
```

#### Token effect

One tool schema while the plugin is mounted, plus one short result string per call. Screenshot bytes are not copied into the session event.

#### KV Cache effect

Prefix-stable while the tool schema is unchanged. Each call appends arguments and the acknowledgement line after the reusable prefix. Takeover does not rewrite the schema; it fails the execute path with a loud error.

## Known Limitations and Deferred Work

- **The default desktop is e2b + xdotool** — there is no Playwright-on-laptop path and no OS-level accessibility tree.
- **Takeover does not stream HID from the browser** — the human completes 2FA on the live frame outside chat; this package only pauses model input.
- **E2B timeout still deletes the VM** — Recover reconnects a persisted id; Reset creates a new sandbox. Pause/leave retention is a later phase.
