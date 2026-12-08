import { useEffect, useMemo, useRef, useState } from 'react'
import type { SwarmAgent } from '@shared/contracts/agents'
import { useTerminalStore } from '@renderer/stores/terminal-store'
import { useWorkspaceStore } from '@renderer/stores/workspace-store'

/** How long the swarm view stays after the last agent finishes, so a quick follow-up does not flicker it. */
export const SWARM_HOLD_MS = 1600
const POLL_MS = 1200
/** Finished agents stay on screen for this long, then fade out of the graph. */
const DONE_VISIBLE_MS = 25_000

export interface SwarmState {
  /** The swarm view is showing (agents working, or just finished). */
  active: boolean
  agents: SwarmAgent[]
  running: number
  /** The user sent the terminal back to full size for this episode. */
  dismiss: () => void
}

/**
 * The sub-agents behind one Claude panel. Polls only while that panel works or
 * while the swarm is on screen, so an idle workspace reads nothing.
 */
export function useSwarm(panelId: string, enabled: boolean): SwarmState {
  // Every folder this panel's Claude can run in: its own worktree first, then the project folder.
  const folderKey = useWorkspaceStore((state) => {
    for (const workspace of Object.values(state.workspaces)) {
      const panel = workspace.panels.find((candidate) => candidate.id === panelId)
      if (!panel) continue
      const project = state.projects.find((item) => item.id === workspace.projectId)
      return JSON.stringify([panel.worktreePath, panel.cwdOverride, project?.folderPath].filter(Boolean))
    }
    return '[]'
  })
  const folders = useMemo(() => JSON.parse(folderKey) as string[], [folderKey])
  const status = useTerminalStore((state) => state.sessions[panelId])
  const working = status === 'busy' || status === 'starting'

  const [agents, setAgents] = useState<SwarmAgent[]>([])
  const [active, setActive] = useState(false)
  const dismissedAt = useRef(0)
  const holdTimer = useRef<number | null>(null)
  const activeRef = useRef(false)
  activeRef.current = active

  useEffect(() => {
    if (!enabled || folders.length === 0) return
    let cancelled = false
    let timer: number | null = null

    const tick = async (): Promise<void> => {
      if (cancelled) return
      if (!working && !activeRef.current) return
      try {
        const snapshot = await window.api.agents.list(folders)
        if (cancelled) return
        const now = Date.now()
        const visible = snapshot.agents.filter(
          (agent) => agent.status === 'running' || now - agent.updatedAt < DONE_VISIBLE_MS
        )
        const running = visible.filter((agent) => agent.status === 'running')
        // Agents that were already finished before the user dismissed the view stay dismissed.
        const fresh = running.some((agent) => agent.startedAt > dismissedAt.current)
        setAgents(visible)
        if (running.length > 0 && (fresh || activeRef.current)) {
          if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
          holdTimer.current = null
          setActive(true)
        } else if (activeRef.current && running.length === 0 && holdTimer.current === null) {
          holdTimer.current = window.setTimeout(() => {
            holdTimer.current = null
            setActive(false)
          }, SWARM_HOLD_MS)
        }
      } catch {
        // A failed read just skips this beat.
      }
    }

    const loop = (): void => {
      void tick().finally(() => {
        if (!cancelled) timer = window.setTimeout(loop, POLL_MS)
      })
    }
    loop()
    return () => {
      cancelled = true
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [enabled, folders, working])

  useEffect(() => () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
  }, [])

  const dismiss = (): void => {
    dismissedAt.current = Date.now()
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    holdTimer.current = null
    setActive(false)
  }

  return {
    active,
    agents,
    running: agents.filter((agent) => agent.status === 'running').length,
    dismiss
  }
}
