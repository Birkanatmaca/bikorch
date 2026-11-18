import type { DeveloperMemory } from '@shared/contracts/developer-intelligence'
import { NeuralField } from './NeuralField'

const CATEGORY_COLORS: Record<string, string> = {
  'About me': '#f2c14e',
  'Coding style': '#ff3d57',
  Tooling: '#d63e52',
  Workflow: '#5ee0a0',
  Languages: '#5eb0ff',
  Architecture: '#ff7ad9',
  Communication: '#ff8f5a',
  Other: '#9aa6bd'
}
const FALLBACK_COLORS = ['#f2c14e', '#ff3d57', '#d63e52', '#5ee0a0', '#5eb0ff', '#ff7ad9', '#ff8f5a', '#f07178']

export interface MemorySpherePoint {
  memory: DeveloperMemory
  /** Unit position inside a star field. */
  x: number
  y: number
  z: number
  color: string
}

export interface MemoryStarLink {
  a: number
  /** -1 means the center node. */
  b: number
  kind: 'core' | 'kin'
}

export function memoryCategoryColor(category: string): string {
  const known = CATEGORY_COLORS[category]
  if (known) return known
  let hash = 0
  for (const char of category) hash = (hash * 33 + char.charCodeAt(0)) >>> 0
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length] ?? FALLBACK_COLORS[0]
}

function mixHash(value: string, salt: number): number {
  let hash = (2166136261 ^ salt) >>> 0
  for (const char of value) {
    hash = (hash ^ char.charCodeAt(0)) >>> 0
    hash = Math.imul(hash, 16777619) >>> 0
  }
  hash = (hash ^ (hash >>> 16)) >>> 0
  hash = Math.imul(hash, 0x7feb352d) >>> 0
  hash = (hash ^ (hash >>> 15)) >>> 0
  hash = Math.imul(hash, 0x846ca68b) >>> 0
  hash = (hash ^ (hash >>> 16)) >>> 0
  return hash / 4294967296
}

function brightCountFor(total: number): number {
  return Math.min(total, Math.max(6, Math.round(Math.sqrt(total) * 2.4)))
}

function nudgeCluster(points: MemorySpherePoint[], count: number): void {
  const minDistance = 0.12
  for (let pass = 0; pass < 8; pass += 1) {
    for (let index = 0; index < count; index += 1) {
      const point = points[index]
      if (!point) continue
      let pushX = 0
      let pushY = 0
      for (let otherIndex = 0; otherIndex < count; otherIndex += 1) {
        if (otherIndex === index) continue
        const other = points[otherIndex]
        if (!other) continue
        const dx = point.x - other.x
        const dy = point.y - other.y
        const distance = Math.hypot(dx, dy) || 0.001
        if (distance >= minDistance) continue
        const push = (minDistance - distance) / distance
        pushX += dx * push
        pushY += dy * push
      }
      point.x += pushX * 0.35
      point.y += pushY * 0.35
    }
  }
}

/** Every memory is drawn, scattered across the field. There is no ring and no cap. */
export function layoutMemorySphere(memories: DeveloperMemory[]): {
  points: MemorySpherePoint[]
  hiddenCount: number
} {
  const ranked = [...memories].sort(
    (a, b) => Number(b.enabled) - Number(a.enabled) || b.lastSeenAt - a.lastSeenAt || a.id.localeCompare(b.id)
  )
  const brightCount = brightCountFor(ranked.length)
  const outer = Math.max(1, Math.sqrt(ranked.length / 48))
  const points: MemorySpherePoint[] = ranked.map((memory, index) => {
    const bright = index < brightCount
    const angle = mixHash(memory.id, 3) * Math.PI * 2
    const shell = bright
      ? 0.08 + mixHash(memory.id, 11) * 0.28
      : 0.16 + mixHash(memory.id, 11) * outer
    return {
      memory,
      x: Math.cos(angle) * shell,
      y: Math.sin(angle) * shell * (bright ? 0.86 : 0.78),
      z: 0,
      color: memoryCategoryColor(memory.category)
    }
  })
  nudgeCluster(points, brightCount)
  return { points, hiddenCount: 0 }
}

/** Same-category memories link to each other. Every memory also links to the center. */
export function linkMemoryStars(points: MemorySpherePoint[]): MemoryStarLink[] {
  const links: MemoryStarLink[] = points.map((_, index) => ({ a: index, b: -1, kind: 'core' }))
  const seen = new Set<string>()
  points.forEach((point, index) => {
    const nearest = points
      .map((other, otherIndex) => ({
        otherIndex,
        distance: otherIndex === index || other.memory.category !== point.memory.category
          ? Number.POSITIVE_INFINITY
          : Math.hypot(point.x - other.x, point.y - other.y, point.z - other.z)
      }))
      .sort((left, right) => left.distance - right.distance)
      .slice(0, 2)
    for (const neighbor of nearest) {
      if (!Number.isFinite(neighbor.distance)) continue
      const key = index < neighbor.otherIndex
        ? `${index}:${neighbor.otherIndex}`
        : `${neighbor.otherIndex}:${index}`
      if (seen.has(key)) continue
      seen.add(key)
      links.push({
        a: Math.min(index, neighbor.otherIndex),
        b: Math.max(index, neighbor.otherIndex),
        kind: 'kin'
      })
    }
  })
  return links
}

interface ProjectedPoint {
  x: number
  y: number
  depth: number
}

export function projectMemoryPoint(
  point: Pick<MemorySpherePoint, 'x' | 'y'>,
  _angle: number,
  radius: number
): ProjectedPoint {
  return { x: point.x * radius, y: point.y * radius, depth: 1 }
}


export function MemoryBrain({
  memories,
  selectedId,
  learning = false,
  onSelectMemory
}: {
  memories: DeveloperMemory[]
  selectedId: string | null
  learning?: boolean
  onSelectMemory: (id: string) => void
}): React.JSX.Element {
  return <NeuralField memories={memories} selectedId={selectedId} learning={learning} onSelectMemory={onSelectMemory} />
}
