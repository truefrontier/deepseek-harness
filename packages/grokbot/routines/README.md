# @deepseek-ai/dsh-routines

English | [中文](README.zh.md)

Bot-owned routines (`ctx.routines`) for the grokbot profile. Each routine stores an owning Bot id, title, prompt, timezone label, and either calendar `at` (weekday/hour/minute) or interval `every` (seconds). Cap 50 routines per Bot; last 20 runs are retained. Persist path defaults to `$DSH_HOME/storages/grokbot-routines.json`. Host `setTimeout` fires while this process is up. A test-run or timer with no live Agent records `skipped` / `no-agent`. A live Agent receives `agent.followup()` with the prompt as a plugin notice.

HTTP under `/grokbot/routines`: `GET /`; `POST /`; `POST /:id/run|enable|disable`; `DELETE /:id`.

## Model Experience

Indirectly, through ordinary plugin follow-up user messages that reuse the Bot's live session, whose prompt, tools, and history stay with that session's composed plugins.

#### KV Cache effect

Each delivered follow-up appends a user message after the reusable prefix of the live session. A skipped run writes host state only and does not touch the model request.

## Known Limitations and Deferred Work

- **Timers die with the host process** — laptop-closed delivery is a later roadmap phase.
- **`at` delays use the host local timezone** — the stored IANA `timezone` field is not applied to `delayUntilNext`.
- **Skip-no-agent is not a retry queue** — the next armed fire tries again; there is no catch-up storm for missed windows.
