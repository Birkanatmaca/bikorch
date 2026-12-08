import { useEffect, useRef, useState } from 'react'
import { ChevronsDown } from 'lucide-react'
import { cn } from '@renderer/lib/utils'
import { lockTerminalLayout, unlockTerminalLayout } from '@renderer/lib/app-events'
import { useSwarm } from '@renderer/hooks/use-swarm'
import { SwarmField } from './SwarmField'

/** Matches the CSS transition on .swarm-term. */
const SHRINK_MS = 340

/**
 * Wraps a Claude terminal. When Claude starts sub-agents the terminal shrinks to a
 * compact strip and the agents appear as nodes tied to it; when they finish, the
 * terminal grows back. The terminal keeps running the whole time, only its box changes.
 */
export function ClaudeSwarmFrame({ panelId, children }: { panelId: string; children: React.ReactNode }): React.JSX.Element {
  const swarm = useSwarm(panelId, true)
  const [mounted, setMounted] = useState(false)
  const [shrunk, setShrunk] = useState(false)
  const lastAgents = useRef(swarm.agents)
  if (swarm.active) lastAgents.current = swarm.agents

  useEffect(() => {
    let timer: number | undefined
    if (swarm.active) {
      setMounted(true)
      // Resizing the terminal on every animation frame would reflow its text constantly: hold, then fit once.
      lockTerminalLayout(panelId)
      const frame = requestAnimationFrame(() => setShrunk(true))
      timer = window.setTimeout(() => unlockTerminalLayout(panelId), SHRINK_MS + 40)
      return () => {
        cancelAnimationFrame(frame)
        window.clearTimeout(timer)
        unlockTerminalLayout(panelId)
      }
    }
    if (mounted) {
      lockTerminalLayout(panelId)
      setShrunk(false)
      timer = window.setTimeout(() => {
        unlockTerminalLayout(panelId)
        setMounted(false)
      }, SHRINK_MS + 60)
      return () => {
        window.clearTimeout(timer)
        unlockTerminalLayout(panelId)
      }
    }
    return undefined
    // `mounted` is read to know whether a leave animation is owed; it must not retrigger this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swarm.active, panelId])

  const agents = swarm.active ? swarm.agents : lastAgents.current

  return (
    <div className={cn('swarm-frame', shrunk && 'is-swarm')}>
      <div className="swarm-term">{children}</div>
      {mounted && (
        <section className={cn('swarm-stage', shrunk && 'is-in')} aria-label="Sub-agents">
          <header className="swarm-bar">
            <i className={cn('swarm-bar-dot', swarm.running > 0 && 'is-live')} aria-hidden />
            <strong>{swarm.running > 0 ? `${swarm.running} agent${swarm.running === 1 ? '' : 's'} working` : 'Agents finished'}</strong>
            <span>{agents.length} in this run</span>
            <button type="button" onClick={swarm.dismiss} title="Back to the full terminal">
              <ChevronsDown className="h-3.5 w-3.5" aria-hidden />
              Terminal
            </button>
          </header>
          <SwarmField agents={agents} leaving={!swarm.active} />
        </section>
      )}
    </div>
  )
}
