import { execFile } from 'child_process'
import { readFile } from 'fs/promises'
import { cpus, loadavg } from 'os'
import type { PulseSample } from '@shared/contracts/dashboard'

/**
 * The live Home traces. One call is a CPU delta plus (at most) one cheap
 * network counter read, and it only runs while Home is visible.
 */

let lastCores: Array<{ idle: number; total: number }> | null = null
let lastNet: { rx: number; tx: number; at: number } | null = null

function coreTimes(): Array<{ idle: number; total: number }> {
  return cpus().map((cpu) => ({
    idle: cpu.times.idle,
    total: Object.values(cpu.times).reduce((a, b) => a + b, 0)
  }))
}

function coreLoads(): number[] {
  const now = coreTimes()
  const previous = lastCores
  lastCores = now
  if (!previous || previous.length !== now.length) return now.map(() => 0)
  return now.map((core, index) => {
    const totalDelta = core.total - previous[index].total
    if (totalDelta <= 0) return 0
    return Math.max(0, Math.min(100, Math.round((1 - (core.idle - previous[index].idle) / totalDelta) * 100)))
  })
}

/** Sums received/sent bytes over physical interfaces from `netstat -ib` output. */
export function parseNetstat(output: string): { rx: number; tx: number } | null {
  let rx = 0
  let tx = 0
  let found = false
  for (const line of output.split('\n')) {
    const tokens = line.trim().split(/\s+/)
    if (tokens.length < 8 || !/^en\d+\*?$/.test(tokens[0]) || !tokens[2]?.startsWith('<Link#')) continue
    // Trailing columns: Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll
    const inBytes = Number(tokens[tokens.length - 5])
    const outBytes = Number(tokens[tokens.length - 2])
    if (!Number.isFinite(inBytes) || !Number.isFinite(outBytes)) continue
    rx += inBytes
    tx += outBytes
    found = true
  }
  return found ? { rx, tx } : null
}

export function parseProcNetDev(output: string): { rx: number; tx: number } | null {
  let rx = 0
  let tx = 0
  let found = false
  for (const line of output.split('\n').slice(2)) {
    const [name, rest] = line.split(':')
    if (!rest || name.trim() === 'lo') continue
    const columns = rest.trim().split(/\s+/).map(Number)
    if (columns.length < 9 || columns.some((value) => !Number.isFinite(value))) continue
    rx += columns[0]
    tx += columns[8]
    found = true
  }
  return found ? { rx, tx } : null
}

async function netCounters(): Promise<{ rx: number; tx: number } | null> {
  try {
    if (process.platform === 'darwin') {
      const output = await new Promise<string>((resolve) => {
        execFile('netstat', ['-ib'], { timeout: 3_000, maxBuffer: 1024 * 1024 }, (_error, stdout) => resolve(String(stdout ?? '')))
      })
      return parseNetstat(output)
    }
    if (process.platform === 'linux') return parseProcNetDev(await readFile('/proc/net/dev', 'utf8'))
  } catch {
    // Throughput just reads as unavailable.
  }
  return null
}

export async function getPulse(): Promise<PulseSample> {
  const cores = coreLoads()
  const counters = await netCounters()
  const now = Date.now()
  let netRxBps: number | null = null
  let netTxBps: number | null = null
  if (counters) {
    if (lastNet && now > lastNet.at) {
      const seconds = (now - lastNet.at) / 1000
      netRxBps = Math.max(0, (counters.rx - lastNet.rx) / seconds)
      netTxBps = Math.max(0, (counters.tx - lastNet.tx) / seconds)
    }
    lastNet = { ...counters, at: now }
  }
  const cpuPercent = cores.length ? Math.round(cores.reduce((sum, value) => sum + value, 0) / cores.length) : 0
  return { collectedAt: now, cpuPercent, cores, load1: loadavg()[0], cpus: cores.length, netRxBps, netTxBps }
}
