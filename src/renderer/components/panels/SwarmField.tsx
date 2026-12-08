import { useEffect, useRef } from 'react'
import type { SwarmAgent } from '@shared/contracts/agents'

/*
 * The agent graph: Claude is the hub at the top, every sub-agent a node tied to it by a ribbon.
 * Working agents pulse and send light down their ribbon; finished ones settle to a green check.
 * Nodes glide to their slots as agents come and go. Canvas 2D; idle when hidden or when the
 * user asks for reduced motion.
 */

const TAU = Math.PI * 2
const RED = '255, 61, 87'
const GREEN = '62, 200, 130'
const INK = '236, 230, 232'
const MUTED = '150, 142, 148'

interface NodeState {
  id: string
  x: number
  y: number
  born: number
  /** 0 → 1 while the ribbon grows out of the hub. */
  grow: number
  leaving: number
}

function ease(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)
}

function short(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function SwarmField({ agents, leaving }: { agents: SwarmAgent[]; leaving: boolean }): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const agentsRef = useRef(agents)
  const leavingRef = useRef(leaving)
  // Set by the drawing effect: with reduced motion there is no loop, so changes ask for one redraw.
  const redrawRef = useRef<(() => void) | null>(null)
  agentsRef.current = agents
  leavingRef.current = leaving
  useEffect(() => {
    redrawRef.current?.()
  }, [agents, leaving])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    // `__forceStill` lets the browser preview render a settled frame, where animation frames do not advance.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || Boolean((window as unknown as { __forceStill?: boolean }).__forceStill)
    const nodes = new Map<string, NodeState>()
    let width = 0
    let height = 0
    let visible = true
    let raf = 0
    let last = performance.now()
    let hub = 0

    const resize = (): void => {
      const box = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      width = Math.max(1, box.width)
      height = Math.max(1, box.height)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    /** Slot for each agent: rows of nodes under the hub; deeper agents sit a row lower. */
    const slots = (list: SwarmAgent[]): Map<string, { x: number; y: number; parent: string | null }> => {
      const result = new Map<string, { x: number; y: number; parent: string | null }>()
      const first = list.filter((agent) => agent.depth <= 1)
      const deeper = list.filter((agent) => agent.depth > 1)
      const perRow = Math.max(1, Math.floor((width - 24) / 168))
      const rows = Math.ceil(first.length / perRow) || 1
      first.forEach((agent, index) => {
        const row = Math.floor(index / perRow)
        const inRow = Math.min(perRow, first.length - row * perRow)
        const col = index - row * perRow
        result.set(agent.id, { x: (width * (col + 1)) / (inRow + 1), y: 112 + row * 96, parent: null })
      })
      deeper.forEach((agent, index) => {
        const parent = [...first].reverse().find((candidate) => candidate.startedAt <= agent.startedAt) ?? first[0] ?? null
        const base = parent ? result.get(parent.id) : null
        const offset = (index % 3 - 1) * 56
        result.set(agent.id, {
          x: Math.min(width - 40, Math.max(40, (base?.x ?? width / 2) + offset)),
          y: 112 + rows * 96,
          parent: parent?.id ?? null
        })
      })
      return result
    }

    const ribbon = (x0: number, y0: number, x1: number, y1: number, progress: number, running: boolean, time: number, seed: number): void => {
      const midY = y0 + (y1 - y0) * 0.55
      const px = (t: number): [number, number] => {
        const u = 1 - t
        return [
          u * u * u * x0 + 3 * u * u * t * x0 + 3 * u * t * t * x1 + t * t * t * x1,
          u * u * u * y0 + 3 * u * u * t * midY + 3 * u * t * t * midY + t * t * t * y1
        ]
      }
      const steps = 28
      const upto = Math.max(0, Math.min(1, progress))
      const color = running ? RED : GREEN
      // The ribbon: a soft wide stroke under a thin bright one.
      for (const [lineWidth, alpha] of [[5, 0.1], [1.6, running ? 0.7 : 0.4]] as const) {
        ctx.beginPath()
        for (let step = 0; step <= steps * upto; step += 1) {
          const [x, y] = px(step / steps)
          if (step === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = `rgba(${color}, ${alpha})`
        ctx.lineWidth = lineWidth
        ctx.lineCap = 'round'
        ctx.stroke()
      }
      if (running && !reduce) {
        for (let index = 0; index < 2; index += 1) {
          const t = ((time * 0.00055 + seed + index * 0.5) % 1)
          if (t > upto) continue
          const [x, y] = px(t)
          const glow = ctx.createRadialGradient(x, y, 0, x, y, 9)
          glow.addColorStop(0, `rgba(${RED}, 0.95)`)
          glow.addColorStop(1, `rgba(${RED}, 0)`)
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(x, y, 9, 0, TAU)
          ctx.fill()
        }
      }
    }

    const draw = (now: number): void => {
      const dt = Math.min(64, now - last)
      last = now
      ctx.clearRect(0, 0, width, height)
      const list = agentsRef.current
      const goal = slots(list)
      const out = leavingRef.current

      for (const agent of list) {
        const slot = goal.get(agent.id)
        if (!slot) continue
        let node = nodes.get(agent.id)
        if (!node) {
          node = { id: agent.id, x: width / 2, y: 40, born: now, grow: 0, leaving: 0 }
          nodes.set(agent.id, node)
        }
        const k = reduce ? 1 : 1 - Math.exp(-dt / 140)
        node.x += (slot.x - node.x) * k
        node.y += (slot.y - node.y) * k
        node.grow = reduce ? 1 : Math.min(1, node.grow + dt / 520)
        node.leaving = out ? (reduce ? 1 : Math.min(1, node.leaving + dt / 420)) : Math.max(0, node.leaving - dt / 200)
      }
      for (const id of [...nodes.keys()]) if (!list.some((agent) => agent.id === id)) nodes.delete(id)

      hub = width / 2
      const hubY = 38
      const time = now

      // Ribbons first, nodes over them.
      list.forEach((agent, index) => {
        const node = nodes.get(agent.id)
        if (!node) return
        const parent = goal.get(agent.id)?.parent
        const from = parent ? nodes.get(parent) : null
        const progress = ease(node.grow) * (1 - ease(node.leaving))
        ribbon(from ? from.x : hub, from ? from.y + 16 : hubY + 16, node.x, node.y - 18, progress, agent.status === 'running', time, (index * 0.173) % 1)
      })

      // The hub: Claude.
      const pulse = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(time * 0.003)
      const hubScale = 1 - ease(Math.max(0, ...[...nodes.values()].map((node) => node.leaving))) * 0.15
      const halo = ctx.createRadialGradient(hub, hubY, 0, hub, hubY, 42)
      halo.addColorStop(0, `rgba(${RED}, ${0.32 + pulse * 0.16})`)
      halo.addColorStop(1, `rgba(${RED}, 0)`)
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(hub, hubY, 42, 0, TAU)
      ctx.fill()
      ctx.strokeStyle = `rgba(${RED}, 0.85)`
      ctx.lineWidth = 1.5
      ctx.setLineDash([3, 4])
      ctx.beginPath()
      ctx.arc(hub, hubY, 17 * hubScale, reduce ? 0 : time * 0.0006, TAU + (reduce ? 0 : time * 0.0006))
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = `rgba(${RED}, 1)`
      ctx.beginPath()
      ctx.arc(hub, hubY, 7 * hubScale, 0, TAU)
      ctx.fill()
      ctx.fillStyle = `rgba(${MUTED}, 0.9)`
      ctx.font = '600 9.5px ui-monospace, Menlo, monospace'
      ctx.textAlign = 'left'
      ctx.fillText('CLAUDE', hub + 28, hubY + 3)

      for (const agent of list) {
        const node = nodes.get(agent.id)
        if (!node) continue
        const appear = ease(node.grow) * (1 - ease(node.leaving))
        if (appear <= 0.01) continue
        const running = agent.status === 'running'
        const color = running ? RED : GREEN
        const breathe = running && !reduce ? 0.5 + 0.5 * Math.sin(time * 0.004 + node.x) : 0
        const radius = 14 * (0.4 + 0.6 * appear)
        ctx.globalAlpha = appear
        const glow = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, radius * 2.6)
        glow.addColorStop(0, `rgba(${color}, ${0.22 + breathe * 0.22})`)
        glow.addColorStop(1, `rgba(${color}, 0)`)
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(node.x, node.y, radius * 2.6, 0, TAU)
        ctx.fill()
        ctx.fillStyle = '#060607'
        ctx.strokeStyle = `rgba(${color}, 0.95)`
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(node.x, node.y, radius, 0, TAU)
        ctx.fill()
        ctx.stroke()
        if (running) {
          ctx.fillStyle = `rgba(${color}, ${0.75 + breathe * 0.25})`
          ctx.beginPath()
          ctx.arc(node.x, node.y, radius * 0.38, 0, TAU)
          ctx.fill()
        } else {
          ctx.strokeStyle = `rgba(${color}, 1)`
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(node.x - 4.5, node.y + 0.5)
          ctx.lineTo(node.x - 1, node.y + 4)
          ctx.lineTo(node.x + 5, node.y - 3.5)
          ctx.stroke()
        }
        ctx.textAlign = 'center'
        ctx.fillStyle = `rgba(${INK}, 0.92)`
        ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif'
        // Keep neighbours' captions apart: about 6px per character within this node's column.
        const cols = Math.min(Math.max(1, list.filter((a) => a.depth <= 1).length), Math.max(1, Math.floor((width - 24) / 168)))
        const room = Math.floor((width / (cols + 1)) / 7.4)
        const cap = Math.min(30, Math.max(room, 14))
        ctx.fillText(short(agent.label, cap), node.x, node.y + radius + 15)
        ctx.fillStyle = `rgba(${MUTED}, 0.95)`
        ctx.font = '10px ui-monospace, Menlo, monospace'
        const secs = Math.max(0, Math.round(((running ? Date.now() : agent.updatedAt) - agent.startedAt) / 1000))
        const detail = running ? (agent.activity ? short(agent.activity, cap) : 'starting…') : `done · ${secs}s · ${agent.toolCalls} calls`
        ctx.fillText(detail, node.x, node.y + radius + 28)
        ctx.globalAlpha = 1
      }
    }

    const frame = (now: number): void => {
      raf = 0
      if (visible) draw(now)
      if (!reduce && visible) raf = requestAnimationFrame(frame)
    }
    const kick = (): void => {
      if (!raf) raf = requestAnimationFrame(frame)
    }

    resize()
    const resizeObserver = new ResizeObserver(() => {
      resize()
      kick()
    })
    resizeObserver.observe(canvas)
    const visibility = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true
      kick()
    })
    visibility.observe(canvas)
    // With reduced motion there is no loop, so redraw when the agents change.
    redrawRef.current = reduce ? () => draw(performance.now()) : kick
    kick()
    return () => {
      if (raf) cancelAnimationFrame(raf)
      redrawRef.current = null
      resizeObserver.disconnect()
      visibility.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} className="swarm-canvas" role="img" aria-label="Claude and its working sub-agents" />
}
