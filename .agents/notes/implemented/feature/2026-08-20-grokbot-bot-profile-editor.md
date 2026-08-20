# Agent Note: Grokbot Agent settings editor

Status: implemented

English | [中文](2026-08-20-grokbot-bot-profile-editor.zh.md)

## Problem

Named Bots persist name, title, job, and description, and `agent/session-start` injects job and description as plugin instructions, but the grokbot web UI only created a Bot from a name. There was no way to view or update another Bot's identity after create, so the roster could not carry a standing role.

## Decision

The idle details column shows Agent settings for the Bot last opened from the roster, else the Bot bound to the current session: name, title, job, and description, saved through `PATCH /grokbot/roster/bots/:id`. Bot actions includes **Edit Profile**, which opens that Bot and the details column. Selecting a different sidebar Bot switches the form because the editor remounts on `bot.id`. Avatar remains the generated blob from the name.

Binding a Bot always mints a conversation with `sessions.create`. `workspaces.connectWorkspace` reuses the workspace blank session, so every new Bot would share Studio's transcript and Agent settings would keep resolving Studio. Opening a Bot whose `sessionId` is empty or already used by another Bot remints.

## Alternatives considered

**A modal owned only by the overflow menu.** It would edit a Bot without switching the conversation, but conversation details is the product home for one Bot's settings, and the inspector already opens for every current session.

**Saving each field on blur.** Faster typing feedback, and also a PATCH per keystroke pause that races the roster poll and overwrites in-progress edits. An explicit Save writes the four fields together.

## Consequences

Job and description changes affect the next `agent/session-start` for that Bot's session, not the already-injected instructions of a running turn. Title is roster chrome; the model sees job and description.

## Testing

`bot-roster.client.spec.tsx` clicks Edit Profile and expects `openBot` plus `openDetails`. `ui.client.spec.tsx` saves the four fields, ignores a blank name, and prefers the roster-selected Bot when two rows share a session. `roster-api.client.spec.ts` covers `pickBot`. `browser-plugin.client.spec.ts` drives the inspector `updateBot` inject and expects `sessions.create` on create, empty bind, and a shared `sessionId`.
