# Agent Note: Grokbot create_bot roster tool

Status: implemented

English | [中文](2026-08-20-grokbot-create-bot-tool.zh.md)

## Problem

The grokbot web UI creates a named Bot through Create new agent and fills name, title, job, and description through Edit Profile / Agent settings. Those writes persist in `$DSH_HOME/storages/grokbot-roster.json` and appear in `sidebar.workspaces`. The grokbot profile still inherits `subagent` from `dsh-web-app`. Asking the current Bot to add a Rails specialist (or any standing teammate) therefore spawned a nested child that never became a roster row, so the human could not open it from the list.

## Decision

`@deepseek-ai/dsh-bot-roster` registers `create_bot` when `ctx.tools` is present. One call writes name plus optional title, job, and description through `ctx.bots.addBot`, the same fields Create new agent plus Edit Profile persist. The new Bot is visible on the roster with an empty `sessionId`. Opening it from the roster mints a conversation, matching the existing empty-bind path. Job and description inject on that Bot's next `agent/session-start`.

The grokbot persona tells the model to call `create_bot` when the human asks to add a teammate, specialist, or agent they can talk to later, and that nested specialists stay inside the current chat.

`POST /grokbot/roster/bots` already accepted those identity fields; the UI create form still sends only a name.

## Alternatives considered

**Disable `subagent` in the grokbot patch.** That would stop nested specialists from being the only "create an agent" tool, but it would also remove one-shot delegated work that is not a standing teammate. The roster tool plus persona keeps both paths and names which one appears on the roster.

**Mint and switch a Session inside `create_bot`.** Create new agent in the UI does that, and it would steal the current conversation while the hiring Bot is still talking. Empty `sessionId` leaves the current chat in place; the first roster click remints.

**A second `update_bot` tool for Edit Profile on an existing row.** Create with all four fields is the hire path. Later identity edits stay on `PATCH /grokbot/roster/bots/:id` and the Agent settings form.

## Consequences

`create_bot` does not open the new Bot's conversation. Nested `subagent` children still do not appear on the roster. Job and description changes still apply only at the next session start for that Bot, as in the [Agent settings editor](2026-08-20-grokbot-bot-profile-editor.md).

## Testing

`roster.spec.ts` executes `create_bot` with a full profile and with name only, hides the first Bot so the visible list omits it, and rejects a blank name. The HTTP suite POSTs title, job, description, and avatar. `loader-composition.spec.ts` boots `create_bot` through a real `cordis.yml`. `grokbot.spec.ts` expects the grokbot persona to name `create_bot`.
