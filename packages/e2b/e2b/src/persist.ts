/**
 * Durable E2B sandbox id for persist mode. The file is host-local; the sandbox
 * itself lives at E2B. Empty or malformed files mean "create on next open".
 * @module @deepseek-ai/dsh-e2b/persist
 */

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/** One persisted sandbox identity. */
export interface PersistedSandbox {
  /** E2B sandbox id accepted by `Sandbox.connect`. */
  sandboxId: string
}

/**
 * Parse a persist-file body into a sandbox id, or `undefined` when the file
 * cannot name a live sandbox.
 * @param raw - UTF-8 file contents.
 * @returns the stored id, or `undefined`.
 */
export function parsePersistedSandbox(raw: string): PersistedSandbox | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
  const sandboxId = (parsed as { sandboxId?: unknown }).sandboxId
  if (typeof sandboxId !== 'string' || sandboxId.trim().length === 0) return undefined
  return { sandboxId }
}

/**
 * Encode one persist record.
 * @param record - sandbox identity to store.
 * @returns JSON with a trailing newline.
 */
export function serializePersistedSandbox(record: PersistedSandbox): string {
  return `${JSON.stringify({ sandboxId: record.sandboxId })}\n`
}

/**
 * Read a persist file; missing or invalid contents are treated as empty.
 * @param path - absolute persist path.
 * @returns the stored record, or `undefined`.
 */
export async function readPersistedSandbox(path: string): Promise<PersistedSandbox | undefined> {
  let raw: string
  try {
    raw = await readFile(path, 'utf8')
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
  return parsePersistedSandbox(raw)
}

/**
 * Write a persist file, creating parent directories.
 * @param path - absolute persist path.
 * @param record - sandbox identity to store.
 */
export async function writePersistedSandbox(path: string, record: PersistedSandbox): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, serializePersistedSandbox(record), 'utf8')
}

/**
 * Remove a persist file. Missing files are success.
 * @param path - absolute persist path.
 */
export async function clearPersistedSandbox(path: string): Promise<void> {
  await rm(path, { force: true })
}
