/** Claude's sub-agents, read from its session transcripts. */

export const AGENTS_IPC = {
  LIST: 'agents:list'
} as const

export interface SwarmAgent {
  /** Claude's agent id (the transcript file name). */
  id: string
  /** The tool call in the parent session that started it. */
  parentToolUseId: string | null
  /** 1 for agents the session started, 2 for agents those agents started. */
  depth: number
  /** The short task description Claude gave it. */
  label: string
  /** general-purpose, Explore, Plan … */
  kind: string
  status: 'running' | 'done'
  startedAt: number
  updatedAt: number
  /** What it is doing right now, e.g. "Read · src/main/index.ts". */
  activity: string | null
  toolCalls: number
}

export interface SwarmSnapshot {
  agents: SwarmAgent[]
  takenAt: number
}
