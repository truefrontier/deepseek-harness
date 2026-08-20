# @deepseek-ai/dsh-bot-roster

English | [中文](README.zh.md)

Durable named Bots and 2–6-member group chats for the grokbot profile (`ctx.bots`). Each Bot or group may bind one Session. Combined occupancy is capped at 50. Persist path defaults to `$DSH_HOME/storages/grokbot-roster.json`. Duplicate copies identity without session history. Hide removes the Bot from the default list and does not pause routines. Delete drops that Bot's session binding and group membership, not the shared computer.

HTTP under `/grokbot/roster`: `GET /` snapshot; `POST /bots` (name plus optional title, job, description, avatar); `PATCH|DELETE /bots/:id`; `POST /bots/:id/duplicate`; `POST /groups`; `PATCH|DELETE /groups/:id`.

When `ctx.tools` is present, the package registers `create_bot` so the model can persist a named teammate with name, title, job, and description in one call. The new Bot appears on the roster with an empty `sessionId`; opening it from the roster mints a conversation. Nested specialists from other tools never become roster rows.

On `agent/session-start`, a bound session receives one plugin user message (`source.plugin` `bot-roster`, `form` `instructions`) built from the Bot's name/job/description or from the group title plus each member's block.

## Model Experience

### Session-start Bot persona

#### What the model sees

When the starting Agent id matches a Bot or group `sessionId`, `agent.inject()` appends one user message. A Bot is `You are ${name}.` plus optional `Job:` and description lines. A group session is introduced, then each member's Bot block.

##### Group lead-in

```markdown
This is a group chat titled ${group.title}. Address teammates by name. Members:
```

#### Token effect

One injected user message per matching session start, sized to that Bot or group's instruction text. Unbound sessions receive nothing from this package.

#### KV Cache effect

The injected message sits in session history after start. Later turns append after it; compaction, not this package, may later drop or summarize it.

### `create_bot`

#### What the model sees

A native tool named `create_bot` with required `name` and optional `title`, `job`, and `description`. Each successful call returns `{ result }` rendered as one text line naming the new Bot and the visible roster.

##### Tool description

```markdown
Create a named teammate Bot on the roster the human uses to open conversations. Set name, title, job, and description in one call. Use this when the human asks to add, hire, or create a teammate, specialist, or agent they can talk to later. Do not delegate that request to a nested specialist: nested specialists stay inside this chat and never appear on the roster.
```

#### Token effect

One tool schema while `ctx.tools` is mounted, plus one short result string per call. The persist file is not copied into the session event.

#### KV Cache effect

Prefix-stable while the tool schema is unchanged. Each call appends arguments and the acknowledgement line after the reusable prefix. Creating a Bot does not rewrite the schema.

## Known Limitations and Deferred Work

- **Groups are roster records, not Agent Teams** — there is no mailbox, nested team, or `@everyone` routing in this package.
- **Persona is session-start only** — editing a live Bot's job does not rewrite an already-injected message.
- **create_bot does not mint or switch a Session** — the new Bot appears on the roster with an empty `sessionId`; opening it from the roster mints a conversation.
- **Malformed persist files become empty** — `parseRoster` does not fail loud on corrupt JSON.
