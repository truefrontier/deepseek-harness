# AGENTS.md — grokbot packages

These rules supplement the repository and package instructions for `packages/grokbot/*`.

- Function plugins export `name` / `inject` / `Config` / `apply` with no default export. Services default-export the class (`ctx.bots`, `ctx.routines`, `ctx.computerUse`).
- `create_bot` persists a roster Bot with name, title, job, and description. Nested `subagent` children never become roster rows.
- Group chats are roster groups of 2–6 Bots. Do not depend on `@deepseek-ai/dsh-experimental-agent-team` from a release bundle.
- Hide does not pause routines. Delete drops that Bot's session binding and routines, not the shared e2b computer.
- `computer_use` results are one-line acknowledgements. Live PNG frames stay on `GET /grokbot/computer/frame`. Typed secrets must not enter the session log; takeover pauses model desktop input.
- Auto Review is `tools/pre-execute` only. Require Approval wins Always Allow. `localToolPermission` gates the local `bash` / `pwsh` names.
- MCP server `instructions` persist in settings in this phase and are not injected into the model.
- Routine `at` delays use the host local timezone, not the stored IANA `timezone` field.
- Product plugins keep a Loader REAL-composition test. Domain math stays pure.
