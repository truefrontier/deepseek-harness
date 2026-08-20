import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  clearPersistedSandbox, parsePersistedSandbox, readPersistedSandbox,
  serializePersistedSandbox, writePersistedSandbox,
} from '../src/persist.ts'

describe('persist file codec', () => {
  it('accepts a sandbox id and rejects empty or malformed bodies', () => {
    expect(parsePersistedSandbox(serializePersistedSandbox({ sandboxId: 'sbx_1' })))
      .toEqual({ sandboxId: 'sbx_1' })
    expect(parsePersistedSandbox('')).toBeUndefined()
    expect(parsePersistedSandbox('{')).toBeUndefined()
    expect(parsePersistedSandbox('[]')).toBeUndefined()
    expect(parsePersistedSandbox('null')).toBeUndefined()
    expect(parsePersistedSandbox('{"sandboxId":""}')).toBeUndefined()
    expect(parsePersistedSandbox('{"sandboxId":1}')).toBeUndefined()
  })

  it('reads, writes, and clears a persist file, treating a missing file as empty', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-e2b-persist-'))
    const path = join(dir, 'nested', 'e2b-sandbox.json')
    await expect(readPersistedSandbox(path)).resolves.toBeUndefined()
    await writePersistedSandbox(path, { sandboxId: 'sbx_live' })
    expect(await readFile(path, 'utf8')).toBe('{"sandboxId":"sbx_live"}\n')
    await expect(readPersistedSandbox(path)).resolves.toEqual({ sandboxId: 'sbx_live' })
    await writeFile(path, '{', 'utf8')
    await expect(readPersistedSandbox(path)).resolves.toBeUndefined()
    await expect(readPersistedSandbox(dir)).rejects.toThrow()
    await clearPersistedSandbox(path)
    await expect(readPersistedSandbox(path)).resolves.toBeUndefined()
    await clearPersistedSandbox(path)
  })
})
