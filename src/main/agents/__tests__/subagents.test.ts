import { describe, expect, it } from 'vitest'
import { encodeProjectFolder, parseAgentTranscript } from '../subagents'

const line = (type: string, at: string, message: unknown): string => JSON.stringify({ type, timestamp: at, message })
const meta = { agentType: 'Explore', description: 'Audit onboarding', toolUseId: 'toolu_1', spawnDepth: 1 }

describe('encodeProjectFolder', () => {
  it('turns every non-alphanumeric character into a dash', () => {
    expect(encodeProjectFolder('/Users/birkan-is/bikorch')).toBe('-Users-birkan-is-bikorch')
    expect(encodeProjectFolder('/Users/a b/c.d')).toBe('-Users-a-b-c-d')
  })
})

describe('parseAgentTranscript', () => {
  const start = line('user', '2026-10-13T14:00:00.000Z', { content: 'go' })
  const tool = line('assistant', '2026-10-13T14:00:05.000Z', {
    stop_reason: 'tool_use',
    content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/a/b.ts' } }]
  })
  const now = Date.parse('2026-10-13T14:00:10.000Z')

  it('is running while it works, and shows the latest tool', () => {
    const agent = parseAgentTranscript('x', [start, tool].join('\n'), meta, now - 2000, now)
    expect(agent.status).toBe('running')
    expect(agent.activity).toBe('Read · /a/b.ts')
    expect(agent.toolCalls).toBe(1)
    expect(agent.label).toBe('Audit onboarding')
    expect(agent.kind).toBe('Explore')
    expect(agent.parentToolUseId).toBe('toolu_1')
  })

  it('is done after its final answer', () => {
    const end = line('assistant', '2026-10-13T14:00:09.000Z', { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] })
    const agent = parseAgentTranscript('x', [start, tool, end].join('\n'), meta, now - 1000, now)
    expect(agent.status).toBe('done')
    expect(agent.activity).toBeNull()
  })

  it('is done when the meta file says it finished', () => {
    const agent = parseAgentTranscript('x', [start, tool].join('\n'), { ...meta, finished: true }, now - 500, now)
    expect(agent.status).toBe('done')
  })

  it('is done once it hands its result back', () => {
    const handback = line('assistant', '2026-10-13T14:00:08.000Z', {
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', name: 'SubagentHandback', input: { message: 'done' } }]
    })
    const agent = parseAgentTranscript('x', [start, tool, handback].join('\n'), meta, now - 500, now)
    expect(agent.status).toBe('done')
  })

  it('treats a long-silent transcript as finished', () => {
    const later = now + 120_000
    const agent = parseAgentTranscript('x', [start, tool].join('\n'), meta, now, later)
    expect(agent.status).toBe('done')
  })

  it('ignores broken lines', () => {
    const agent = parseAgentTranscript('x', ['{oops', start, tool].join('\n'), {}, now, now)
    expect(agent.label).toBe('Agent')
    expect(agent.depth).toBe(1)
  })
})
