/** Durable Bot and group identities. Types only. @module @deepseek-ai/dsh-bot-roster/types */

/** One named teammate. */
export type BotId = string & { readonly __brand: 'BotId' }

/** One shared group chat of 2–6 Bots. */
export type GroupId = string & { readonly __brand: 'GroupId' }

/** One durable Bot record. */
export interface BotRecord {
  /** Stable identity. */
  id: BotId
  /** Display name. */
  name: string
  /** Short title shown in the roster. */
  title: string
  /** Longer description; injected as model-facing instructions. */
  description: string
  /** Job / role line; injected as model-facing instructions. */
  job: string
  /** Optional avatar URL or data URI. */
  avatar: string
  /** Pinned Bots sort first. */
  pinned: boolean
  /** Hidden Bots stay off the default list; hide does not pause routines. */
  hidden: boolean
  /** Bound live session, when one exists. */
  sessionId: string
  /** Unix ms. */
  createdAt: number
}

/** One durable group of Bots sharing a session. */
export interface GroupRecord {
  /** Stable identity. */
  id: GroupId
  /** Display name. */
  name: string
  /** Short title. */
  title: string
  /** Member Bot ids, length 2–6. */
  memberIds: BotId[]
  /** Pinned groups sort first. */
  pinned: boolean
  /** Hidden groups stay off the default list. */
  hidden: boolean
  /** Bound live session, when one exists. */
  sessionId: string
  /** Unix ms. */
  createdAt: number
}

/** Combined roster document. */
export interface RosterState {
  /** Named Bots. */
  bots: BotRecord[]
  /** Group chats. */
  groups: GroupRecord[]
}

/** Fields a caller may set when creating a Bot. */
export interface CreateBotInput {
  /** Display name. */
  name: string
  /** Optional title; defaults to name. */
  title?: string
  /** Optional description. */
  description?: string
  /** Optional job line. */
  job?: string
  /** Optional avatar. */
  avatar?: string
}

/** Partial Bot update. */
export interface UpdateBotInput {
  /** Display name. */
  name?: string
  /** Title. */
  title?: string
  /** Description. */
  description?: string
  /** Job line. */
  job?: string
  /** Avatar. */
  avatar?: string
  /** Pin flag. */
  pinned?: boolean
  /** Hide flag. */
  hidden?: boolean
  /** Bound session id; empty string clears it. */
  sessionId?: string
}

/** Fields a caller may set when creating a group. */
export interface CreateGroupInput {
  /** Display name. */
  name: string
  /** Optional title; defaults to name. */
  title?: string
  /** Member Bot ids (2–6). */
  memberIds: readonly string[]
}

/** Partial group update. */
export interface UpdateGroupInput {
  /** Display name. */
  name?: string
  /** Title. */
  title?: string
  /** Replacement member list. */
  memberIds?: readonly string[]
  /** Pin flag. */
  pinned?: boolean
  /** Hide flag. */
  hidden?: boolean
  /** Bound session id; empty string clears it. */
  sessionId?: string
}
