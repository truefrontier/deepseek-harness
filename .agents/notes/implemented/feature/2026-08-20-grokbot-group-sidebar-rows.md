# Agent Note: Grokbot group chats as sidebar rows

Status: implemented

English | [中文](2026-08-20-grokbot-group-sidebar-rows.zh.md)

## Problem

The grokbot roster persisted 2–6-member groups and the + menu posted them, but the sidebar treated a group as a disabled Bot blob with a ×. Create did not mint a Session, the row was not a conversation, and the collapsed rail omitted groups. From the product, group creation did not add a group chat to the agent list.

## Decision

A group is a first-class sidebar conversation. Create and open mint through `sessions.create` and `PATCH /grokbot/roster/groups/:id` the same way Bots bind, reminting when `sessionId` is empty or already used by another Bot or group. The row is a stacked-member `GroupMark` (overlapping Bot blobs in a shared well, +N after three names) with the group name and a member-name preview. Clicking it opens that Session. The collapsed rail shows the same mark. The session header uses `GroupMark` plus the group name; Agent settings and routines stay Bot-only.

`pickConversation` resolves the selected roster id, then the row bound to the current Session, then any bound Bot, then any bound group.

## Alternatives considered

**Keep the disabled Bot-blob row and only wire `createGroup`.** Create would persist a record, but the list would still look like a broken Bot and would not open a group chat.

**Reuse `BotMark` keyed by the group name.** A single blob cannot show that several Bots share the conversation; the stacked well is the discriminator.

**Render groups in a separate "Group chats" section.** The sidebar is one agent list; recency sort puts a newly bound group with the Bots instead of dumping it below them.

## Consequences

A group chat is one Session with `groupInstructions` at `agent/session-start`, not experimental Agent Teams. Opening a group hides Agent settings and per-Bot routines in the details column; Watch computer still frames the shared desktop.

## Testing

`bot-roster.client.spec.tsx` submits New group, clicks the Pair row (`openGroup`), shows member names and +1, and opens the group from the collapsed rail. `browser-plugin.client.spec.ts` expects `sessions.create` on create and on empty or shared group `sessionId`, and `sessions.open` when the group already owns a private Session. `roster-api.client.spec.ts` covers `patchGroup`, `pickConversation`, and `memberBots`. `ui.client.spec.tsx` titles a group header and hides Agent settings for a selected group.
