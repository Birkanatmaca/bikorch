import { describe, expect, it } from 'vitest'
import { parseAnalysis } from '../analyze'

const known = new Set(['a', 'b'])

describe('parseAnalysis', () => {
  it('reads the CLI envelope and drops unknown ids', () => {
    const inner = JSON.stringify({
      summary: 'ok',
      advice: [
        { id: 'a', verdict: 'clean', reason: 'cache' },
        { id: 'zzz', verdict: 'clean', reason: 'not scanned' },
        { id: 'b', verdict: 'maybe', reason: 'bad verdict' }
      ]
    })
    const result = parseAnalysis(JSON.stringify({ result: '```json\n' + inner + '\n```' }), known, 5)
    expect(result.advice).toEqual([{ id: 'a', verdict: 'clean', reason: 'cache' }])
    expect(result.analyzedAt).toBe(5)
  })

  it('rejects replies with no usable advice', () => {
    expect(() => parseAnalysis('{"advice":[]}', known)).toThrow()
    expect(() => parseAnalysis('no json here', known)).toThrow()
  })
})
