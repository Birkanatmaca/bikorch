import type { StorageItem } from '@shared/contracts/storage'
import { recordLog } from '../logs'
import { cleanStorageItems } from './clean'
import { scanStorage } from './scan'

/**
 * Agent worktrees pile up: every run leaves a full copy of the project, often with
 * its build output, and they reached 11 GB on a normal machine. This clears only what
 * is safe by construction: worktrees of finished runs with no unsaved changes (their
 * branches stay in Git) and build output inside finished worktrees. Anything marked
 * "Check first", and worktrees of runs still going, is left for the user.
 */

const FIRST_RUN_DELAY_MS = 2 * 60_000
const EVERY_MS = 6 * 60 * 60_000
const MIN_BYTES = 200 * 1024 * 1024

/** The ids this maintenance may remove on its own. Pure, so it can be tested. */
export function autoCleanableItems(items: StorageItem[]): StorageItem[] {
  return items.filter(
    (item) =>
      item.safety === 'safe' &&
      item.bytes > 0 &&
      (item.id.startsWith('bikorch-worktrees:') || item.id.startsWith('bikorch-worktree-output:'))
  )
}

let running = false

export async function runAutoCare(): Promise<number> {
  if (running) return 0
  running = true
  try {
    const report = await scanStorage()
    const chosen = autoCleanableItems(report.items)
    const total = chosen.reduce((sum, item) => sum + item.bytes, 0)
    if (chosen.length === 0 || total < MIN_BYTES) return 0
    const results = await cleanStorageItems(chosen.map((item) => item.id))
    const freed = results.reduce((sum, result) => sum + result.freedBytes, 0)
    recordLog('info', `Freed ${(freed / 1024 ** 3).toFixed(1)} GB from finished agent worktrees (${results.filter((r) => r.ok).length}/${results.length} items).`, 'storage')
    return freed
  } catch (error) {
    recordLog('warn', `Worktree maintenance failed: ${error instanceof Error ? error.message : String(error)}`, 'storage')
    return 0
  } finally {
    running = false
  }
}

/** Starts the background maintenance. Returns a stop function. */
export function startAutoCare(): () => void {
  const first = setTimeout(() => void runAutoCare(), FIRST_RUN_DELAY_MS)
  const timer = setInterval(() => void runAutoCare(), EVERY_MS)
  first.unref?.()
  timer.unref?.()
  return () => {
    clearTimeout(first)
    clearInterval(timer)
  }
}
