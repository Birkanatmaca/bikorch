import { describe, expect, it, vi } from 'vitest'
import type { StorageItem } from '@shared/contracts/storage'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' } }))
vi.mock('../scan', () => ({ scanStorage: vi.fn() }))
vi.mock('../clean', () => ({ cleanStorageItems: vi.fn() }))
vi.mock('../../logs', () => ({ recordLog: vi.fn() }))

import { autoCleanableItems } from '../auto-care'

const item = (id: string, safety: StorageItem['safety'], bytes = 1000): StorageItem =>
  ({ id, safety, bytes, label: id, detail: '', group: 'bikorch', path: '/x', lastUsedAt: null }) as unknown as StorageItem

describe('autoCleanableItems', () => {
  it('takes only safe worktree items', () => {
    const picked = autoCleanableItems([
      item('bikorch-worktrees:a', 'safe'),
      item('bikorch-worktree-output:b', 'safe'),
      item('bikorch-worktree-output:c', 'caution'),
      item('bikorch-orphan-worktrees:d', 'safe'),
      item('bikorch:web-cache', 'safe'),
      item('dev-npm:e', 'safe'),
      item('bikorch-worktrees:f', 'safe', 0)
    ])
    expect(picked.map((entry) => entry.id)).toEqual(['bikorch-worktrees:a', 'bikorch-worktree-output:b'])
  })
})
