import { spawn } from 'child_process'
import { homedir } from 'os'
import type { StorageAdvice, StorageAnalysis, StorageItem } from '@shared/contracts/storage'
import { resolveSpawnConfigCandidates, spawnEnv } from '../cli/adapters'
import { scanStorage, scannedItems } from './scan'

const ANALYZE_TIMEOUT_MS = 120_000
const MAX_REASON = 160
const MAX_SUMMARY = 320

const INSTRUCTIONS = `You are the disk-cleanup advisor inside a developer app. Below is a JSON list of folders found on this developer's machine. For each one decide whether deleting it is safe: it must be a cache, download, dependency folder or build output that its tool recreates, must not break the user's running work, and must not hold anything that cannot be regenerated (source code, databases, sign-ins, settings, unpushed work, user documents).
Rules:
- verdict "clean" only when you are confident deleting is harmless or merely costs a rebuild/redownload.
- verdict "keep" for anything uncertain, recently used (projects touched in the last 30 days), or irreplaceable.
- Use only the facts supplied. Do not invent ids.
- reason: one short sentence in English, max 20 words.
Reply with ONLY a JSON object, no markdown fences:
{"summary":"<one or two sentences>","advice":[{"id":"<id>","verdict":"clean"|"keep","reason":"<why>"}]}`

function tidyPath(path: string): string {
  const home = homedir()
  return path.startsWith(home) ? `~${path.slice(home.length)}` : path
}

export function buildAnalysisPrompt(items: StorageItem[], now = Date.now()): string {
  const rows = items.map((item) => ({
    id: item.id,
    group: item.group,
    label: item.label,
    what: item.detail,
    path: tidyPath(item.path),
    megabytes: Math.round(item.bytes / (1024 * 1024)),
    daysSinceUsed: item.lastUsedAt ? Math.floor((now - item.lastUsedAt) / 86_400_000) : null,
    scannerSafety: item.safety
  }))
  return `${INSTRUCTIONS}\n\n${JSON.stringify(rows)}`
}

/** Pulls the JSON object out of the CLI envelope or a fenced/plain model reply. */
function extractJson(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('Claude did not return a result')
  return JSON.parse(text.slice(start, end + 1))
}

/** Keeps only advice for items we actually scanned; anything else is dropped. */
export function parseAnalysis(raw: string, knownIds: Set<string>, now = Date.now()): StorageAnalysis {
  let body: unknown = extractJson(raw)
  const envelope = body as { result?: unknown; is_error?: unknown }
  if (envelope && typeof envelope.result === 'string') {
    if (envelope.is_error === true) throw new Error(envelope.result.slice(0, 200))
    body = extractJson(envelope.result)
  }
  const parsed = body as { summary?: unknown; advice?: unknown }
  const advice: StorageAdvice[] = []
  const seen = new Set<string>()
  if (Array.isArray(parsed.advice)) {
    for (const entry of parsed.advice) {
      const row = entry as Partial<StorageAdvice>
      if (typeof row?.id !== 'string' || !knownIds.has(row.id) || seen.has(row.id)) continue
      if (row.verdict !== 'clean' && row.verdict !== 'keep') continue
      seen.add(row.id)
      advice.push({
        id: row.id,
        verdict: row.verdict,
        reason: typeof row.reason === 'string' ? row.reason.trim().slice(0, MAX_REASON) : ''
      })
    }
  }
  if (advice.length === 0) throw new Error('Claude returned no usable advice')
  return {
    analyzedAt: now,
    summary: typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, MAX_SUMMARY) : '',
    advice
  }
}

function runClaude(prompt: string): Promise<string> {
  const config = resolveSpawnConfigCandidates('claude')[0]
  if (!config) return Promise.reject(new Error('Claude CLI is not installed'))
  return new Promise((resolve, reject) => {
    // Plan mode: the advisor can read but never change anything.
    const child = spawn(config.command, [...config.args, '-p', '--output-format', 'json', '--permission-mode', 'plan'], {
      cwd: homedir(),
      env: spawnEnv(),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    })
    let out = ''
    let err = ''
    let settled = false
    const finish = (done: () => void): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      done()
      try {
        child.kill()
      } catch {
        // Already gone.
      }
    }
    const timer = setTimeout(() => finish(() => reject(new Error('Claude took too long to analyze'))), ANALYZE_TIMEOUT_MS)
    child.stdout.on('data', (chunk: Buffer) => { out += chunk.toString() })
    child.stderr.on('data', (chunk: Buffer) => { err = (err + chunk.toString()).slice(-1000) })
    child.on('error', (error) => finish(() => reject(error)))
    child.on('exit', (code) => {
      if (code === 0 && out.trim()) finish(() => resolve(out))
      else finish(() => reject(new Error(err.trim() || `Claude exited with code ${code ?? 'unknown'}`)))
    })
    child.stdin.on('error', () => undefined)
    child.stdin.end(prompt)
  })
}

/** Asks Claude which scanned items are safe to clean. Advice only; nothing is deleted here. */
export async function analyzeStorage(): Promise<StorageAnalysis> {
  if (scannedItems().length === 0) await scanStorage()
  const items = scannedItems().map((entry) => entry.item)
  if (items.length === 0) throw new Error('Nothing to analyze. Scan storage first.')
  const raw = await runClaude(buildAnalysisPrompt(items))
  return parseAnalysis(raw, new Set(items.map((item) => item.id)))
}
