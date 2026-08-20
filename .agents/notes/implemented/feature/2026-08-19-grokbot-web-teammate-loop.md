# Agent Note: Grok Bot web teammate loop on DeepSeek Harness

Status: implemented

English | [中文](2026-08-19-grokbot-web-teammate-loop.zh.md)

## Problem

Grok Bot.app is a named-Bot product: roster, shared computer, computer-use, MCP/skills/routines, Auto Review, and group chats. Stock dsh web is a coding-agent composition. The fork needs that teammate loop as plugins and one profile, without cloning the Electron asar and without depending on private experimental Agent Teams from a release bundle.

## Decision

Phase 1 ships as `dsh --profile grokbot web`. The shipped template is `dsh-base` + `dsh-web-app` + `@deepseek-ai/dsh-bundle-grokbot`. New host packages live under [`packages/grokbot/`](../../../../packages/grokbot/README.md). The living phase list is [`docs/grokbot-parity-roadmap.md`](../../../../docs/grokbot-parity-roadmap.md).

The grokbot bundle inserts persistent e2b (`persist: true` on [`dsh-e2b`](../../../../packages/e2b/e2b/README.md)), `fs-e2b`, `subprocess-e2b`, schedule, bot-roster, computer-use, routines, auto-review, mcp-plugins, and the `ui-grokbot` client roster. It restates the system-prompt persona as a teammate Bot on a shared computer. It disables local `subprocess` / `fs-sandbox` so default tools inhabit the sandbox, and disables `ui-workspace` so `sidebar.workspaces` can list Bots. The browser half hides the stock brand and New Session control through sidebar display tokens, keeps the collapse toggle (panel icon on the collapsed rail), and opens the details column for the idle Agent settings / Watch / Routines inspector.

`ctx.bots` persists named Bots and 2–6-member groups in `$DSH_HOME/storages/grokbot-roster.json`, cap 50 combined. Duplicate copies identity without the session. Hide does not pause routines. Delete drops that Bot's session id and routines, not the shared computer. `agent/session-start` injects job/description as plugin instructions. The model creates a roster Bot through `create_bot`; nested specialists never become roster rows.

Computer-use is one `computer_use` tool (screenshot, click, type, scroll, wait) against an injectable desktop handle. Takeover pauses those tools and serves PNG frames on `GET /grokbot/computer/frame` without appending keystrokes to the session log.

Auto Review rules persist under the `grokbot-auto-review` settings namespace. Require Approval wins over Always Allow. `localToolPermission` (`never` / `ask` / `always`) gates the local `bash`/`pwsh` names when those tools are composed.

MCP servers persist under `grokbot-mcp` and mount `dsh-mcp-client` instances. Experimental `@deepseek-ai/dsh-experimental-agent-team` is not a grokbot-bundle dependency; group chats are roster groups.

## Alternatives considered

- **Electron/asar clone for visual parity** — product source of truth is the installed app and public docs; copying asar is out of product.
- **Depend on experimental Agent Teams from the grokbot bundle** — release members must not reference `packages/experimental/*`; groups therefore live on `ctx.bots`.
- **A second `ctx.e2b` package (`dsh-e2b-persistent`)** — two owners of the same Context key fight TypeScript merging and Loader identity; persist/reconnect belongs on the existing sandbox owner.
- **Replace the whole web client** — capability before chrome; grokbot restyles tokens, occupies `sidebar.workspaces` with a chat-list roster, and occupies `conversation.details.idle` with Agent settings, Watch computer, plus Routines rather than forking `ui-sidebar`.

## Consequences

`dsh --profile grokbot web` is the only in-box way to get this composition. Laptop-closed always-on, durable memory, teach-by-demo, and native apps remain later phases on the roadmap. Operators without `E2B_API_KEY` can still boot the grokbot profile when `persist` is true; `getSandbox()` and `computer_use` fail until a key exists.
