# Grok Bot parity roadmap

English | [中文](grokbot-parity-roadmap.zh.md)

This fork's Phase 1 surface is `dsh --profile grokbot web`. Later phases unlock jobs that Phase 1 cannot do. Lean rule: **capability before chrome.** Do not start a later phase until the earlier phase's acceptance line is true.

```mermaid
flowchart LR
  p1[P1 web teammate loop]
  p2[P2 always-on host]
  p3[P3 memory teach collab]
  p4[P4 desktop app]
  p5[P5 iOS]
  p6[P6 platform admin]
  p1 --> p2 --> p3 --> p4 --> p5 --> p6
```

## Phase 1 — Web teammate loop (current)

**Job you can do:** Create named Bots, hand them work in the browser, watch them use a shared persistent computer, attach MCP/skills, approve risky actions, run a scheduled routine while `dsh` is up.

**Ships:** fork + `grokbot` profile; bot roster; persistent e2b computer; minimal computer-use + takeover; MCP Plugins + `/` skills + Bot-owned routines; Auto Review; group chats; web UI restyle; this roadmap.

**Acceptance:** two Bots, one MCP server, Watch computer, one approval, one routine — without Grok Bot.app.

Phase 1 checkboxes:

- [x] `truefrontier/deepseek-harness` fork with `upstream` and this roadmap
- [x] `dsh --profile grokbot web` template (`dsh-base` + `dsh-web-app` + `dsh-bundle-grokbot`)
- [x] Named Bots (`ctx.bots`): pin, hide, duplicate without history, 50 cap, persona from job/description
- [x] Persistent shared e2b computer (`persist` on `dsh-e2b`) plus Recover / Reset
- [x] `computer_use` screenshot/click/type/scroll/wait against the e2b desktop
- [x] Human takeover that keeps typed secrets out of the session log
- [x] MCP Plugins settings, `@` Bot/connector sources, `/` skills per Bot
- [x] Bot-owned routines (calendar `at` + weekday, cap 50/Bot, last 20 runs)
- [x] Auto Review Require Approval vs Always Allow (Require wins)
- [x] Group chats of 2–6 Bots (Bot roster groups; not experimental Agent Teams)
- [x] Grok-styled grokbot web roster and settings cards

**Honest constraints in this phase**

- The Cordis agent loop stays in the host `dsh` process. e2b relocates filesystem and process only.
- Routines fire only while `dsh web` is running.
- Stock e2b without `persist: true` still deletes the sandbox on timeout or disposal.
- Group chats are Bot-roster groups with a shared session. Experimental Agent Teams cannot be a release-bundle dependency.
- Approvals remain `ask` / `never` at the stock seam; this phase adds saved Always Allow / Require rules on `tools/pre-execute`.
- Event-triggered routines (Slack/GitHub MCP) wait for Phase 3.

## Phase 2 — Always-on host

**Job you can do:** Close the laptop. Bots keep turning, routines fire, the e2b computer stays signed in.

**Ships:** headless `dsh` supervisor on an always-on machine; local web UI as a thin client; routine delivery without a live browser Session; sandbox pause/resume that survives host restart; optional pause-routines-after-long-absence prompt.

**Not yet:** Electron, iOS, teach-by-demo.

## Phase 3 — Memory, teach, collaboration polish

**Job you can do:** A Bot remembers the role across weeks; you teach a browser workflow once; group work looks like messaging teammates.

**Ships:** durable per-Bot memory; teach-a-task recording; threads, reactions, reply-to; command palette / cross-conversation search; MCP event-triggered routines; `@everyone`; Agent-team limits that still block parity (rename, delete member, name reuse, nested teams).

**Not yet:** native apps, marketplace OAuth catalog, billing.

## Phase 4 — Desktop app

**Job you can do:** Install a macOS app, dock badge, OS notifications, local-exec policy matching Settings → Execution on Local Computer, auto-update.

**Ships:** Electron or Tauri wrapper around the grokbot web UI; `grokbot://` URL scheme; OS notifications; local-exec daemon; Windows after macOS is stable.

**Not yet:** iOS, Cursor SSO, Team Setup.

## Phase 5 — iOS companion

**Job you can do:** Same Bots and threads on iPhone; approve/deny; push when a Bot needs you.

**Ships:** iOS client against the Phase 2 host; New Group Chat; notification permission; push delivery. No second agent loop on device.

## Phase 6 — Platform / admin

**Job you can do:** The rest of Settings that are product, not Cursor lock-in.

**Ships, only if still missing:** connector Marketplace; Team Setup; Auto Review sync across desktops; egress tunnel; WebAuthn proxy; MCP box servers; usage/billing UI only if we meter; optional non-Cursor identity.

## Never / out of product

- Copy or reverse-engineer Grok Bot.app asar
- Rebrand all `@deepseek-ai` packages
- Claim Cursor's cloud VM, SSO, or privacy-mode contract as ours
- Nested "Bots as a security boundary" (all Bots share one computer)
- Linux desktop (Grok Bot has none)

## Deferred inventory

- **P2:** laptop-closed turns; routines without a live browser Session; host reconnect to paused e2b; pause-routines-after-absence
- **P3:** teach-by-demonstration; hierarchical/durable Bot memory; threads; reactions; reply-to; command palette; cross-conversation search; MCP event triggers; `@everyone`; group image handoffs; teammate rename/delete; nested teams; auto-release task owners
- **P4:** macOS .app; auto-update; dock/OS notifications; URL scheme; window state; local-exec daemon; two-computer flap pin; Windows .exe
- **P5:** iOS app; iOS push; iPhone group-chat chrome
- **P6:** OAuth connector marketplace; Team Setup; Auto Review sync across desktops; egress tunnel; WebAuthn proxy; MCP box servers; usage/billing; non-Cursor identity
- **Won't:** asar clone; Cursor account/privacy/Legacy Privacy Mode; treating Bots as isolation; Linux desktop
