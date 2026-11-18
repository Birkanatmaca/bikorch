import { useEffect, useMemo, useRef, useState } from 'react'
import type { DeveloperMemory } from '@shared/contracts/developer-intelligence'
import { cn } from '@renderer/lib/utils'

/*
 * A living neural field: every memory is a neuron, each category a cluster, and the core pulses
 * signals along the synapses. Pure canvas 2D with a gentle 3D rotation; it stops drawing when
 * hidden, off screen, or when the user asks for reduced motion.
 */

const TAU = Math.PI * 2
const HEIGHT = 320

const PALETTE = ['#ff4d63', '#e0a83c', '#3ec882', '#4fc3d9', '#9d8cff', '#e8e2e4', '#ff8a5c', '#7fd1b9']

const CATEGORY_COLORS: Record<string, string> = {
  'About me': '#e0a83c',
  'Coding style': '#ff4d63',
  Tooling: '#4fc3d9',
  Workflow: '#3ec882',
  Languages: '#9d8cff',
  Architecture: '#ff8a5c',
  Communication: '#7fd1b9',
  Other: '#c9c2c5'
}

function colorFor(category: string): string {
  const known = CATEGORY_COLORS[category]
  if (known) return known
  let hash = 0
  for (const char of category) hash = (hash * 33 + char.charCodeAt(0)) >>> 0
  return PALETTE[hash % PALETTE.length] ?? PALETTE[0]!
}

function rgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)]
}

function rand(seed: string, salt: number): number {
  let hash = (2166136261 ^ salt) >>> 0
  for (const char of seed) {
    hash = (hash ^ char.charCodeAt(0)) >>> 0
    hash = Math.imul(hash, 16777619) >>> 0
  }
  hash = (hash ^ (hash >>> 16)) >>> 0
  hash = Math.imul(hash, 0x7feb352d) >>> 0
  hash = (hash ^ (hash >>> 15)) >>> 0
  return hash / 4294967296
}

interface Neuron {
  id: string
  memory: DeveloperMemory
  x: number
  y: number
  z: number
  size: number
  color: [number, number, number]
  category: string
  phase: number
  anchor: boolean
}

interface Synapse {
  a: number // neuron index, -1 = core
  b: number
}

interface Signal {
  link: number
  t: number
  speed: number
}

export interface NeuralGraph {
  neurons: Neuron[]
  synapses: Synapse[]
  categories: Array<{ name: string; hex: string; count: number }>
}

export function buildGraph(memories: DeveloperMemory[]): NeuralGraph {
  const groups = new Map<string, DeveloperMemory[]>()
  for (const memory of memories) {
    const list = groups.get(memory.category) ?? []
    list.push(memory)
    groups.set(memory.category, list)
  }
  const names = [...groups.keys()].sort()
  const neurons: Neuron[] = []
  const synapses: Synapse[] = []
  names.forEach((name, groupIndex) => {
    const list = groups.get(name)!
    // Cluster centres sit on a fibonacci sphere so categories spread evenly in 3D.
    const k = (groupIndex + 0.5) / names.length
    const polar = Math.acos(1 - 2 * k)
    const azimuth = groupIndex * 2.399963
    const radius = 0.58 + (names.length > 1 ? 0.12 : 0)
    const cx = Math.sin(polar) * Math.cos(azimuth) * radius
    const cy = Math.cos(polar) * radius * 0.9
    const cz = Math.sin(polar) * Math.sin(azimuth) * radius
    const hex = colorFor(name)
    const ranked = [...list].sort(
      (a, b) => b.confidence * (b.enabled ? 1 : 0.2) - a.confidence * (a.enabled ? 1 : 0.2) || a.id.localeCompare(b.id)
    )
    const first = neurons.length
    ranked.forEach((memory, index) => {
      const spread = 0.1 + Math.sqrt(ranked.length) * 0.045
      const theta = rand(memory.id, 1) * TAU
      const phi = Math.acos(2 * rand(memory.id, 2) - 1)
      const reach = (index === 0 ? 0 : 0.4 + rand(memory.id, 3) * 0.6) * spread
      neurons.push({
        id: memory.id,
        memory,
        x: cx + Math.sin(phi) * Math.cos(theta) * reach,
        y: cy + Math.cos(phi) * reach,
        z: cz + Math.sin(phi) * Math.sin(theta) * reach,
        size: 1.6 + Math.min(1, memory.confidence) * 1.5 + Math.min(1, memory.evidenceCount / 8) * 1.2 + (index === 0 ? 1.6 : 0),
        color: rgb(hex),
        category: name,
        phase: rand(memory.id, 4) * TAU,
        anchor: index === 0
      })
    })
    // Each cluster's strongest neuron wires to the core; the rest hang off their nearest neighbours.
    synapses.push({ a: -1, b: first })
    for (let i = first + 1; i < neurons.length; i += 1) {
      const me = neurons[i]!
      const near = neurons
        .slice(first, i)
        .map((other, offset) => ({ index: first + offset, d: Math.hypot(me.x - other.x, me.y - other.y, me.z - other.z) }))
        .sort((p, q) => p.d - q.d)
      if (near[0]) synapses.push({ a: near[0].index, b: i })
      if (near[1] && near[1].d < 0.34) synapses.push({ a: near[1].index, b: i })
    }
  })
  // A few long-range links between neighbouring clusters make it read as one network.
  const anchors = neurons.map((neuron, index) => ({ neuron, index })).filter((entry) => entry.neuron.anchor)
  if (anchors.length > 2) {
    anchors.forEach((entry, i) => {
      const next = anchors[(i + 1) % anchors.length]
      if (next) synapses.push({ a: entry.index, b: next.index })
    })
  }
  return {
    neurons,
    synapses,
    categories: names.map((name) => ({ name, hex: colorFor(name), count: groups.get(name)!.length }))
  }
}

interface Screen { x: number; y: number; r: number; depth: number }

export function NeuralField({
  memories,
  selectedId,
  learning,
  onSelectMemory
}: {
  memories: DeveloperMemory[]
  selectedId: string | null
  learning: boolean
  onSelectMemory: (id: string) => void
}): React.JSX.Element {
  const graph = useMemo(() => buildGraph(memories), [memories])
  const [focusCategory, setFocusCategory] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef({ graph, selectedId, learning, focusCategory, onSelectMemory })
  stateRef.current = { graph, selectedId, learning, focusCategory, onSelectMemory }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    const ctx = context
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let raf = 0
    let visible = true
    let last = 0
    let spin = 0.6
    let sweep = 0
    let spawnAt = 0
    let hover = -1
    let pointer: { x: number; y: number } | null = null
    const signals: Signal[] = []
    let screen: Screen[] = []

    const resize = (): void => {
      const box = canvas.getBoundingClientRect()
      width = Math.max(120, Math.round(box.width))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(HEIGHT * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const frame = (now: number): void => {
      raf = 0
      if (!visible || document.hidden) return
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
      last = now
      const { graph: g, selectedId: selected, learning: busy, focusCategory: focus } = stateRef.current
      if (!reduce) {
        spin += dt * 0.16
        sweep = (sweep + dt * (busy ? 1.6 : 0.7)) % TAU
      }
      const t = now / 1000
      const cx = width / 2
      const cy = HEIGHT / 2 + 4
      const scale = Math.min(width * 0.5, HEIGHT * 0.56)
      const cosY = Math.cos(spin)
      const sinY = Math.sin(spin)
      const tilt = 0.32
      const cosX = Math.cos(tilt)
      const sinX = Math.sin(tilt)

      ctx.clearRect(0, 0, width, HEIGHT)
      ctx.lineWidth = 1
      for (let ring = 1; ring <= 3; ring += 1) {
        ctx.strokeStyle = `rgba(255,255,255,${0.035 + (ring === 2 ? 0.015 : 0)})`
        ctx.beginPath()
        ctx.ellipse(cx, cy, scale * (0.45 + ring * 0.3), scale * (0.45 + ring * 0.3) * 0.62, 0, 0, TAU)
        ctx.stroke()
      }

      screen = g.neurons.map((n) => {
        const bob = reduce ? 0 : Math.sin(t * 0.9 + n.phase) * 0.012
        const x1 = n.x * cosY - n.z * sinY
        const z1 = n.x * sinY + n.z * cosY
        const y1 = (n.y + bob) * cosX - z1 * sinX
        const z2 = (n.y + bob) * sinX + z1 * cosX
        const persp = 1 / (1 - z2 * 0.35)
        return { x: cx + x1 * scale * persp, y: cy + y1 * scale * persp, r: persp, depth: z2 }
      })
      const core: Screen = { x: cx, y: cy, r: 1, depth: 0 }
      const at = (index: number): Screen => (index < 0 ? core : screen[index]!)

      const selectedIndex = selected ? g.neurons.findIndex((n) => n.id === selected) : -1
      const lit = new Set<number>()
      const anchorIndex = hover >= 0 ? hover : selectedIndex
      if (anchorIndex >= 0) {
        lit.add(anchorIndex)
        g.synapses.forEach((s) => {
          if (s.a === anchorIndex && s.b >= 0) lit.add(s.b)
          if (s.b === anchorIndex && s.a >= 0) lit.add(s.a)
        })
      }
      const dimmed = (i: number): boolean => {
        if (focus) return g.neurons[i]!.category !== focus
        if (anchorIndex >= 0) return !lit.has(i)
        return false
      }

      g.synapses.forEach((s) => {
        const from = at(s.a)
        const to = at(s.b)
        const owner = g.neurons[s.b]!
        const faded = (s.a >= 0 && dimmed(s.a)) || dimmed(s.b)
        const depth = (from.depth + to.depth) / 2
        const alpha = (faded ? 0.04 : 0.16 + (depth + 1) * 0.07) * (s.a < 0 ? 1.2 : 1)
        const [r, gr, b] = owner.color
        const grad = ctx.createLinearGradient(from.x, from.y, to.x, to.y)
        grad.addColorStop(0, `rgba(${r},${gr},${b},${alpha * 0.5})`)
        grad.addColorStop(1, `rgba(${r},${gr},${b},${alpha})`)
        ctx.strokeStyle = grad
        ctx.lineWidth = s.a < 0 ? 1.1 : 0.8
        ctx.beginPath()
        ctx.moveTo(from.x, from.y)
        ctx.lineTo(to.x, to.y)
        ctx.stroke()
      })

      if (!reduce && g.synapses.length > 0) {
        spawnAt -= dt
        if (spawnAt <= 0) {
          spawnAt = busy ? 0.07 : 0.32 + Math.random() * 0.3
          const fromCore = g.synapses.map((s, i) => (s.a < 0 ? i : -1)).filter((i) => i >= 0)
          const pickCore = Math.random() < 0.55 && fromCore.length > 0
          const link = pickCore ? fromCore[Math.floor(Math.random() * fromCore.length)]! : Math.floor(Math.random() * g.synapses.length)
          signals.push({ link, t: 0, speed: 0.5 + Math.random() * 0.6 })
          if (signals.length > 40) signals.shift()
        }
        for (let i = signals.length - 1; i >= 0; i -= 1) {
          const signal = signals[i]!
          signal.t += dt * signal.speed
          const link = g.synapses[signal.link]
          if (!link) { signals.splice(i, 1); continue }
          if (signal.t >= 1) {
            // Chain onward from the neuron just reached so activity ripples through a cluster.
            const next = g.synapses.map((s, index) => ({ s, index })).filter(({ s, index }) => index !== signal.link && s.a === link.b)
            if (next.length > 0 && Math.random() < 0.8) {
              signal.link = next[Math.floor(Math.random() * next.length)]!.index
              signal.t = 0
            } else {
              signals.splice(i, 1)
            }
            continue
          }
          const from = at(link.a)
          const to = at(link.b)
          const px = from.x + (to.x - from.x) * signal.t
          const py = from.y + (to.y - from.y) * signal.t
          const [r, gr, b] = g.neurons[link.b]!.color
          const tail = Math.max(0, signal.t - 0.18)
          ctx.strokeStyle = `rgba(${r},${gr},${b},0.8)`
          ctx.lineWidth = 1.6
          ctx.beginPath()
          ctx.moveTo(from.x + (to.x - from.x) * tail, from.y + (to.y - from.y) * tail)
          ctx.lineTo(px, py)
          ctx.stroke()
          ctx.fillStyle = '#fff'
          ctx.beginPath()
          ctx.arc(px, py, 1.7, 0, TAU)
          ctx.fill()
        }
      }

      const order = g.neurons.map((_, i) => i).sort((p, q) => screen[p]!.depth - screen[q]!.depth)
      for (const i of order) {
        const n = g.neurons[i]!
        const p = screen[i]!
        const faded = dimmed(i)
        const isSelected = i === selectedIndex
        const isHover = i === hover
        const angle = (Math.atan2(p.y - cy, p.x - cx) + TAU) % TAU
        const delta = Math.min(Math.abs(angle - sweep), TAU - Math.abs(angle - sweep))
        const flash = reduce ? 0 : Math.max(0, 1 - delta / 0.35)
        const pulse = 1 + (reduce ? 0 : Math.sin(t * 2 + n.phase) * 0.12)
        const radius = n.size * p.r * pulse * (n.memory.enabled ? 1 : 0.7) * (isHover || isSelected ? 1.35 : 1)
        const alpha = (faded ? 0.18 : n.memory.enabled ? 0.55 + (p.depth + 1) * 0.22 : 0.3) + flash * 0.3
        const [r, gr, b] = n.color
        if (!faded) {
          const glowR = radius * (4 + flash * 3)
          const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR)
          glow.addColorStop(0, `rgba(${r},${gr},${b},${(0.28 + flash * 0.4) * Math.min(1, alpha + 0.2)})`)
          glow.addColorStop(1, `rgba(${r},${gr},${b},0)`)
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(p.x, p.y, glowR, 0, TAU)
          ctx.fill()
        }
        ctx.fillStyle = `rgba(${r},${gr},${b},${Math.min(1, alpha)})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, radius, 0, TAU)
        ctx.fill()
        if (n.anchor && !faded) {
          ctx.strokeStyle = `rgba(${r},${gr},${b},0.55)`
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(p.x, p.y, radius + 3.2, 0, TAU)
          ctx.stroke()
        }
        if (isSelected || isHover) {
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 1.2
          ctx.beginPath()
          ctx.arc(p.x, p.y, radius + 3, 0, TAU)
          ctx.stroke()
        }
      }

      // Core: breathing red heart with counter-rotating dashed rings.
      const breathe = reduce ? 1 : 1 + Math.sin(t * 1.6) * 0.08 + (busy ? Math.sin(t * 9) * 0.06 : 0)
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, 46 * breathe)
      halo.addColorStop(0, 'rgba(255,45,70,0.55)')
      halo.addColorStop(0.4, 'rgba(255,45,70,0.16)')
      halo.addColorStop(1, 'rgba(255,45,70,0)')
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(cx, cy, 46 * breathe, 0, TAU)
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(255,45,70,0.7)'
      ctx.setLineDash([3, 5])
      ctx.lineDashOffset = -t * 6
      ctx.beginPath()
      ctx.arc(cx, cy, 15 * breathe, 0, TAU)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(255,45,70,0.35)'
      ctx.lineDashOffset = t * 8
      ctx.beginPath()
      ctx.arc(cx, cy, 22 * breathe, 0, TAU)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = '#ff2d46'
      ctx.beginPath()
      ctx.arc(cx, cy, 6 * breathe, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(cx, cy, 2.4, 0, TAU)
      ctx.fill()

      if (!reduce) {
        const ex = cx + Math.cos(sweep) * scale * 1.2
        const ey = cy + Math.sin(sweep) * scale * 0.8
        const sweepGrad = ctx.createLinearGradient(cx, cy, ex, ey)
        sweepGrad.addColorStop(0, 'rgba(255,45,70,0.35)')
        sweepGrad.addColorStop(1, 'rgba(255,45,70,0)')
        ctx.strokeStyle = sweepGrad
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(ex, ey)
        ctx.stroke()
      }

      if (hover >= 0 && pointer) {
        const n = g.neurons[hover]!
        const p = screen[hover]!
        const text = n.memory.content.length > 54 ? `${n.memory.content.slice(0, 53)}…` : n.memory.content
        ctx.font = '11px Inter, system-ui, sans-serif'
        const w = Math.min(width - 12, ctx.measureText(text).width + 20)
        const lx = Math.max(6, Math.min(width - w - 6, p.x - w / 2))
        const ly = p.y > HEIGHT - 50 ? p.y - 38 : p.y + 16
        ctx.fillStyle = 'rgba(8,8,10,0.94)'
        ctx.strokeStyle = `rgba(${n.color[0]},${n.color[1]},${n.color[2]},0.7)`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.roundRect(lx, ly, w, 24, 5)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#f3eaec'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, lx + 10, ly + 12.5, w - 16)
      }

      if (reduce) return
      raf = requestAnimationFrame(frame)
    }

    const start = (): void => {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame)
    }
    resize()
    start()

    const observer = new ResizeObserver(() => {
      resize()
      if (reduce) raf = requestAnimationFrame(frame)
    })
    observer.observe(canvas)
    const visibility = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting)
      if (visible) start()
    })
    visibility.observe(canvas)
    const onVisibility = (): void => { if (!document.hidden) start() }
    document.addEventListener('visibilitychange', onVisibility)

    const locate = (event: PointerEvent): { x: number; y: number } => {
      const box = canvas.getBoundingClientRect()
      return { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    const nearest = (point: { x: number; y: number }): number => {
      let best = -1
      let bestDistance = 13
      screen.forEach((s, i) => {
        const d = Math.hypot(s.x - point.x, s.y - point.y)
        if (d < bestDistance) { best = i; bestDistance = d }
      })
      return best
    }
    const onMove = (event: PointerEvent): void => {
      pointer = locate(event)
      hover = nearest(pointer)
      canvas.style.cursor = hover >= 0 ? 'pointer' : 'default'
      if (reduce) raf = requestAnimationFrame(frame)
    }
    const onLeave = (): void => {
      hover = -1
      pointer = null
      canvas.style.cursor = 'default'
      if (reduce) raf = requestAnimationFrame(frame)
    }
    const onClick = (event: PointerEvent): void => {
      const index = nearest(locate(event))
      const neuron = index >= 0 ? stateRef.current.graph.neurons[index] : undefined
      if (neuron) stateRef.current.onSelectMemory(neuron.id)
    }
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('pointerdown', onClick)

    return () => {
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
      visibility.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('pointerdown', onClick)
    }
  }, [])

  const empty = graph.neurons.length === 0
  return (
    <div className={cn('neural-field', learning && 'is-learning')}>
      <div className="neural-hud">
        <span><i /> {learning ? 'Learning' : 'Neural link'}</span>
        <span>{graph.neurons.length}N · {graph.synapses.length}S</span>
      </div>
      <canvas ref={canvasRef} className="neural-canvas" style={{ height: HEIGHT }} role="img" aria-label={`Memory network with ${graph.neurons.length} memories`} />
      {empty && <p className="neural-empty">No memories yet. As you work, patterns form here.</p>}
      {graph.categories.length > 0 && (
        <div className="neural-legend" role="group" aria-label="Memory categories">
          {graph.categories.map((category) => (
            <button
              key={category.name}
              type="button"
              className={cn(focusCategory === category.name && 'is-on')}
              aria-pressed={focusCategory === category.name}
              onClick={() => setFocusCategory(focusCategory === category.name ? null : category.name)}
            >
              <i style={{ background: category.hex, boxShadow: `0 0 8px ${category.hex}` }} />
              {category.name}
              <b>{category.count}</b>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
