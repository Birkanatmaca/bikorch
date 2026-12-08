import { useSyncExternalStore } from 'react'
import type { PulseSample } from '@shared/contracts/dashboard'
import { useTerminalStore } from '@renderer/stores/terminal-store'
import { isDocumentHidden } from '@renderer/lib/visibility'

/** One reading per second, kept for the last ~2 minutes. Shared by every live widget. */
export const PULSE_INTERVAL_MS = 1000
export const PULSE_HISTORY = 120

export interface PulseFrame {
  at: number
  cpu: number
  /** load1 as a percentage of the core count, capped for display. */
  load: number
  cores: number[]
  rx: number | null
  tx: number | null
  /** Agent sessions working right now. */
  agents: number
}

let frames: PulseFrame[] = []
let listeners = new Set<() => void>()
let timer: number | null = null
let latestSample: PulseSample | null = null

function emit(): void {
  frames = frames.slice()
  listeners.forEach((listener) => listener())
}

function workingAgents(): number {
  return Object.values(useTerminalStore.getState().sessions).filter((status) => status === 'busy' || status === 'starting').length
}

async function tick(): Promise<void> {
  if (isDocumentHidden()) return
  let sample: PulseSample | null = null
  try {
    sample = await window.api.dashboard.pulse()
  } catch {
    sample = null
  }
  if (!sample) return
  latestSample = sample
  frames.push({
    at: sample.collectedAt,
    cpu: sample.cpuPercent,
    load: Math.min(100, (sample.load1 / Math.max(1, sample.cpus)) * 100),
    cores: sample.cores,
    rx: sample.netRxBps,
    tx: sample.netTxBps,
    agents: workingAgents()
  })
  if (frames.length > PULSE_HISTORY) frames.splice(0, frames.length - PULSE_HISTORY)
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (timer === null) {
    void tick()
    timer = window.setInterval(() => void tick(), PULSE_INTERVAL_MS)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer)
      timer = null
    }
  }
}

/** The pulse history; sampling runs only while a live widget is mounted. */
export function usePulse(): PulseFrame[] {
  return useSyncExternalStore(subscribe, () => frames)
}

export function latestPulse(): PulseSample | null {
  return latestSample
}
