import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }))
vi.mock('../../persistence/database', () => ({ listPersistedProjectFolders: () => [] }))
vi.mock('../../resources/disk', () => ({ clearBrowserCaches: async () => 0 }))
vi.mock('../../git/git-exec', () => ({ isWorkingTreeDirty: async () => false, pathExists: async () => false, runGit: async () => '' }))

import { withTimeout } from '../clean'

describe('withTimeout', () => {
  it('passes the result through when work finishes in time', async () => {
    await expect(withTimeout(Promise.resolve(7), 1000, 'late')).resolves.toBe(7)
  })

  it('rejects when work never finishes', async () => {
    vi.useFakeTimers()
    const pending = withTimeout(new Promise<number>(() => undefined), 500, 'late')
    const assertion = expect(pending).rejects.toThrow('late')
    await vi.advanceTimersByTimeAsync(501)
    await assertion
    vi.useRealTimers()
  })

  it('keeps the original failure', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 1000, 'late')).rejects.toThrow('boom')
  })
})
