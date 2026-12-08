import { app } from 'electron'
import { readdir, readFile, stat } from 'fs/promises'
import { homedir } from 'os'
import { join } from 'path'
import type { SwarmAgent, SwarmSnapshot } from '@shared/contracts/agents'

/**
 * Claude Code writes each sub-agent's transcript to
 * <projects>/<encoded folder>/<session>/subagents/agent-<id>.jsonl, with a
 * .meta.json next to it. Reading those shows who is working, on what, and when
 * they finish, without guessing from terminal output.
 */

/** A transcript untouched for this long with no final answer is treated as finished. */
const STALL_MS = 60_000
/** Agents older than this are not part of the current swarm. */
const RECENT_MS = 15 * 60_000

interface Cached {
  size: number
  mtimeMs: number
  /** The meta file is written when the agent finishes, after the last transcript line. */
  metaMtimeMs: number
  agent: SwarmAgent
}

const cache = new Map<string, Cached>()

/** Claude names a project folder after its path with every non-alphanumeric character as "-". */
export function encodeProjectFolder(folderPath: string): string {
  return folderPath.replace(/[^a-zA-Z0-9]/g, '-')
}

function summarizeToolInput(name: string, input: unknown): string {
  const data = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const pick = [data.file_path, data.path, data.pattern, data.command, data.url, data.query, data.description].find(
    (value) => typeof value === 'string' && value.length > 0
  ) as string | undefined
  if (!pick) return name
  const short = pick.replace(/\s+/g, ' ').trim()
  return `${name} · ${short.length > 70 ? `${short.slice(0, 69)}…` : short}`
}

interface Meta {
  agentType?: string
  description?: string
  toolUseId?: string
  spawnDepth?: number
  /** Claude marks the meta file once the agent has handed its result back. */
  finished?: boolean
}

/** Reads one agent transcript. Pure, so it can be tested with sample text. */
export function parseAgentTranscript(id: string, text: string, meta: Meta, mtimeMs: number, now: number): SwarmAgent {
  let startedAt = 0
  let updatedAt = 0
  let toolCalls = 0
  let activity: string | null = null
  let finished = false
  let handedBack = false

  for (const line of text.split('\n')) {
    if (!line) continue
    let entry: { type?: string; timestamp?: string; message?: { stop_reason?: string | null; content?: unknown } }
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    const at = entry.timestamp ? Date.parse(entry.timestamp) : NaN
    if (!Number.isNaN(at)) {
      if (!startedAt) startedAt = at
      updatedAt = at
    }
    if (entry.type !== 'assistant' && entry.type !== 'user') continue
    if (entry.type === 'user') {
      finished = false
      continue
    }
    const content = entry.message?.content
    if (Array.isArray(content)) {
      for (const block of content as Array<{ type?: string; name?: string; input?: unknown }>) {
        if (block.type === 'tool_use' && block.name) {
          toolCalls += 1
          activity = summarizeToolInput(block.name, block.input)
          if (block.name === 'SubagentHandback') handedBack = true
        }
      }
    }
    const reason = entry.message?.stop_reason
    finished = reason === 'end_turn' || reason === 'stop_sequence' || reason === 'max_tokens'
  }

  const last = Math.max(updatedAt, mtimeMs)
  const stalled = now - last > STALL_MS
  const done = meta.finished === true || handedBack || finished || stalled
  return {
    id,
    parentToolUseId: meta.toolUseId ?? null,
    depth: meta.spawnDepth && meta.spawnDepth > 0 ? meta.spawnDepth : 1,
    label: meta.description?.trim() || 'Agent',
    kind: meta.agentType?.trim() || 'agent',
    status: done ? 'done' : 'running',
    startedAt: startedAt || mtimeMs,
    updatedAt: last,
    activity: done ? null : activity,
    toolCalls
  }
}

function profileRoots(): string[] {
  const roots = [join(homedir(), '.claude', 'projects')]
  return roots
}

async function claudeProjectRoots(): Promise<string[]> {
  const roots = profileRoots()
  const profiles = join(app.getPath('userData'), 'cli-profiles', 'claude')
  for (const entry of await readdir(profiles, { withFileTypes: true }).catch(() => [])) {
    if (entry.isDirectory()) roots.push(join(profiles, entry.name, 'projects'))
  }
  return roots
}

async function readAgent(path: string, now: number): Promise<SwarmAgent | null> {
  const info = await stat(path).catch(() => null)
  if (!info || now - info.mtimeMs > RECENT_MS) return null
  const metaPath = path.replace(/\.jsonl$/, '.meta.json')
  const metaInfo = await stat(metaPath).catch(() => null)
  const metaMtimeMs = metaInfo?.mtimeMs ?? 0
  const cached = cache.get(path)
  const id = path.slice(path.lastIndexOf('agent-') + 6).replace(/\.jsonl$/, '')
  if (cached && cached.size === info.size && cached.mtimeMs === info.mtimeMs && cached.metaMtimeMs === metaMtimeMs) {
    // Unchanged on disk, but "stalled" depends on the clock.
    if (cached.agent.status === 'done' || now - info.mtimeMs <= STALL_MS) return cached.agent
    return { ...cached.agent, status: 'done', activity: null }
  }
  const [text, metaText] = await Promise.all([
    readFile(path, 'utf8').catch(() => ''),
    readFile(metaPath, 'utf8').catch(() => '{}')
  ])
  let meta: Meta = {}
  try {
    meta = JSON.parse(metaText) as Meta
  } catch {
    meta = {}
  }
  const agent = parseAgentTranscript(id, text, meta, info.mtimeMs, now)
  cache.set(path, { size: info.size, mtimeMs: info.mtimeMs, metaMtimeMs, agent })
  return agent
}

/**
 * The sub-agents started from these folders in the last few minutes. An isolated Claude panel
 * runs in its own worktree folder, not the project folder, and Claude keys its transcripts by
 * that working directory, so the caller passes every folder the panel could run in.
 */
export async function listSubagents(folderPaths: string[]): Promise<SwarmSnapshot> {
  const now = Date.now()
  const encodedFolders = [...new Set(folderPaths.filter(Boolean).map(encodeProjectFolder))]
  const agents: SwarmAgent[] = []
  for (const root of await claudeProjectRoots()) {
    for (const encoded of encodedFolders) {
    const projectDir = join(root, encoded)
    const sessions = await readdir(projectDir, { withFileTypes: true }).catch(() => [])
    for (const session of sessions) {
      if (!session.isDirectory()) continue
      const dir = join(projectDir, session.name, 'subagents')
      const names = await readdir(dir).catch(() => [] as string[])
      for (const name of names) {
        if (!name.startsWith('agent-') || !name.endsWith('.jsonl')) continue
        const agent = await readAgent(join(dir, name), now)
        if (agent) agents.push(agent)
      }
    }
    }
  }
  agents.sort((a, b) => a.startedAt - b.startedAt)
  return { agents, takenAt: now }
}
