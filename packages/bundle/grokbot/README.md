# `@deepseek-ai/dsh-bundle-grokbot`

English | [中文](README.zh.md)

The grokbot profile bundle. [`cordis.patch.yml`](cordis.patch.yml) rides over [`dsh-base`](../base/README.md) and [`dsh-web-app`](../web-app/README.md): it restates the coding persona as a teammate Bot on a shared `/workspace`, disables local `subprocess` / `fs-sandbox` / `ui-workspace`, and inserts persistent e2b (`persist: true`, `cwd: /home/user/workspace`, `timeoutMs: 3600000`), `fs-e2b`, `subprocess-e2b`, `time-context`, `schedule`, bot-roster, computer-use, routines, auto-review, mcp-plugins, and [`dsh-client-ui-grokbot`](../../client/ui-grokbot/README.md). Boot with `dsh --profile grokbot`. The living phase list is the [parity roadmap](../../../docs/grokbot-parity-roadmap.md).

This package ships no runtime glue plugin; its substance is the patch list. Named insert rows are dependencies so `healProfilesModuleFallback` can resolve them from the dsh installation. Experimental Agent Teams are not a dependency; group chats are roster groups.

## Model Experience

Indirectly, through the inserted host rows (e2b, bot-roster, computer-use, routines, auto-review, mcp-plugins, and ui-grokbot), each of which owns any model-facing registration it makes.

#### KV Cache effect

No direct invalidation; this package contributes no request tokens of its own.

## Known Limitations and Deferred Work

- **The agent loop stays in the host process** — e2b relocates filesystem and process only. Laptop-closed always-on is a later roadmap phase.
- **Routines fire only while this host is up** — a closed `dsh` process does not deliver calendar follow-ups.
- **E2B timeout still kills a persisted sandbox** — `persist` reconnects after host disposal; `timeoutMs` expiry still deletes the remote VM.
