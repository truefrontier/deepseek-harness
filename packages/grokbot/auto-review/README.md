# @deepseek-ai/dsh-auto-review

English | [中文](README.zh.md)

Auto Review on `tools/pre-execute` for the grokbot profile. Saved rules match a tool name (exact or a single `*` glob). `require` asks for approval; `always-allow` skips the rest of the waterfall for that call. Require wins when both match. Settings namespace `grokbot-auto-review` also stores `localToolPermission` (`never` / `ask` / `always`) for the local `bash` and `pwsh` tool names.

This package registers no model-facing schema. Decisions are `allow`, `ask`, or `deny` on the existing tool pipeline.

## Model Experience

None, as this package only returns pre-execute allow, ask, or deny decisions and registers no prompt, schema, or tool result.

#### KV Cache effect

No direct invalidation; this package does not contribute request tokens.

## Known Limitations and Deferred Work

- **Rules are host-local settings** — they do not sync across desktops.
- **Local-exec gating is by tool name** — only `bash` and `pwsh` honor `localToolPermission`; other executors are unaffected.
- **Always Allow is not a stock approval vocabulary** — it is this waterfall short-circuit, not a new `ctx.approval` enum.
