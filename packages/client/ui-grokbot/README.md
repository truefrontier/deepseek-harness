# @deepseek-ai/dsh-client-ui-grokbot

English | [中文](README.zh.md)

Grokbot browser half: occupies `sidebar.workspaces` with named Bots (search, pinned tiles, pin/hide/duplicate/delete, Bot actions → Edit Profile) and group chats (stacked member marks, member-name preview, create/open bind a Session like a Bot), occupies `conversation.session.header` with the Bot or group name, occupies `conversation.details.idle` with Agent settings (name, title, job, description) for a Bot, Watch computer, and per-Bot routines (and opens the details column), shadows `settings.trigger` as Plugins, contributes a profile chip on `sidebar.footer.action`, contributes Plugins cards keyed `grokbot-auto-review`, `grokbot-mcp`, and `grokbot-computer`, and adds an `@` input-trigger source named `bots`. Theme tokens override `--dsw-*` while the plugin is mounted and hide the stock sidebar brand and New Session control. The collapse toggle stays, and a collapsed rail shows the panel icon. The node half's `apply()` is empty so the plugin appears in the Host Loader; HTTP lives on the grokbot host packages.

Product copy is English in both `zh` and `en` dictionaries in this fork. Styling uses CSS modules and `--dsw-*` tokens, not Tailwind.

## Model Experience

None, as this package is a browser-side UI layer and registers nothing model-facing.

#### KV Cache effect

None; the package never assembles or sends provider requests.

## Known Limitations and Deferred Work

- **Roster state is polled over same-origin HTTP** — there is no live Host push for Bot rows.
- **Each Bot or group binds its own session** — create and open mint through `sessions.create`. `connectWorkspace` is not used, because it reuses the workspace blank session. Opening a Bot or group whose `sessionId` is empty or already used by another roster row remints.
- **Agent settings persist name, title, job, and description** — job and description are injected at `agent/session-start`; avatar stays the generated blob from the name.
- **Connector `@` sources beyond Bots are out of this package** — MCP server names stay on the Plugins card.
