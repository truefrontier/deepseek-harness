# Grokbot

[English](grokbot.md) | 中文

具名 Bot、共享持久 Agent Computer、computer-use 工具、MCP 插件设置、Auto Review，以及 Bot 所属 routines，用于 `dsh --profile grokbot`。[`packages/grokbot/`](../../packages/grokbot/) 下的包 README 负责组合、持久化路径与工具行为；本页保存 `ctx.bots`、`ctx.computerUse` 与 `ctx.routines` 的生成 Cordis API。[对等路线图](../grokbot-parity-roadmap.md) 负责阶段清单。

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — this section is byte-identical in both language sides of the page. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

<a id="ctxbots--botroster"></a>

### `ctx.bots` — `BotRoster`

Durable Bot roster. Hide does not pause routines; delete drops that Bot's session binding and group membership, not the shared computer.

```ts cordis-catalog
/**
 * Snapshot the roster after the persist file loads.
 * @returns the current state.
 */
async snapshot(): Promise<RosterState>

/**
 * Create a Bot.
 * @param input - identity fields.
 * @returns the created Bot.
 */
async addBot(input: CreateBotInput): Promise<BotRecord>

/**
 * Duplicate a Bot without session history.
 * @param id - source Bot.
 * @returns the copy.
 */
async duplicate(id: string): Promise<BotRecord>

/**
 * Patch a Bot.
 * @param id - Bot id.
 * @param patch - fields to change.
 * @returns the updated Bot.
 */
async patchBot(id: string, patch: UpdateBotInput): Promise<BotRecord>

/**
 * Delete a Bot.
 * @param id - Bot id.
 */
async removeBot(id: string): Promise<void>

/**
 * Create a group.
 * @param input - name and members.
 * @returns the group.
 */
async addGroup(input: CreateGroupInput): Promise<GroupRecord>

/**
 * Patch a group.
 * @param id - group id.
 * @param patch - fields to change.
 * @returns the updated group.
 */
async patchGroup(id: string, patch: UpdateGroupInput): Promise<GroupRecord>

/**
 * Delete a group.
 * @param id - group id.
 */
async removeGroup(id: string): Promise<void>
```

Source: [`packages/grokbot/bot-roster/src/index.ts:62`](../../packages/grokbot/bot-roster/src/index.ts)

<a id="ctxcomputeruse--computeruseruntime"></a>

### `ctx.computerUse` — `ComputerUseRuntime`

Shared desktop control: one `computer_use` tool, takeover, and `/grokbot/computer/frame`.

```ts cordis-catalog
/**
 * Replace the desktop driver (tests and alternate providers).
 * @param desktop - next driver.
 */
setDesktop(desktop: DesktopComputer): void

/**
 * Run one action against the live desktop.
 * @param args - canonical action.
 * @returns model-facing acknowledgement.
 */
async run(args: ComputerUseArgs): Promise<string>

/**
 * Pause model desktop control. Human input must use the live frame, not chat.
 * @param active - takeover flag.
 */
setTakeover(active: boolean): void
```

Source: [`packages/grokbot/computer-use/src/index.ts:55`](../../packages/grokbot/computer-use/src/index.ts)

<a id="ctxroutines--routineruntime"></a>

### `ctx.routines` — `RoutineRuntime`

Host-timer routine table keyed by Bot.

```ts cordis-catalog
/**
 * Snapshot after load.
 * @returns current routines.
 */
async snapshot(): Promise<RoutineRecord[]>

/**
 * Create a routine and arm its timer.
 * @param input - create fields.
 * @returns the record.
 */
async add(input: CreateRoutineInput): Promise<RoutineRecord>

/**
 * Pause or resume.
 * @param id - routine id.
 * @param enabled - next flag.
 */
async setEnabled(id: string, enabled: boolean): Promise<void>

/**
 * Delete one routine.
 * @param id - routine id.
 */
async remove(id: string): Promise<void>

/**
 * Drop routines for a deleted Bot.
 * @param botId - owner.
 */
async removeForBot(botId: string): Promise<void>

/**
 * Test-run now (also used by the host timer).
 * @param id - routine id.
 */
async fire(id: string): Promise<void>
```

Source: [`packages/grokbot/routines/src/index.ts:51`](../../packages/grokbot/routines/src/index.ts)
<!-- END GENERATED cordis-surface -->
