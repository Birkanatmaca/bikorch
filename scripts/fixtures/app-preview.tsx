// Browser-only harness: renders the real App with a permissive mock of window.api
// so the UI can be screenshotted without Electron. No real data is touched.
let t = 0
const noop = (): Promise<undefined> => Promise.resolve(undefined)
function mock(path: string[]): unknown {
  return new Proxy(function () {}, {
    get: (_t, key: string) => {
      if (key === 'then') return undefined
      if (key === 'platform') return 'darwin'
      if (path.join('.') === 'dashboard' && key === 'pulse') {
        return () => {
          t += 1
          const beat = (n: number): number => Math.max(0, Math.sin(n) * 40 + Math.sin(n * 2.7) * 20 + 35 + (Math.random() - 0.5) * 14)
          const cores = Array.from({ length: 10 }, (_v, i) => Math.round(Math.min(100, beat(t / 3 + i * 1.3))))
          return Promise.resolve({
            collectedAt: Date.now(),
            cpuPercent: Math.round(cores.reduce((a, b) => a + b, 0) / cores.length),
            cores,
            load1: 3.2 + Math.sin(t / 5) * 2,
            cpus: 10,
            netRxBps: Math.max(0, 900_000 + Math.sin(t / 4) * 700_000 + (t % 17 === 0 ? 4_000_000 : 0)),
            netTxBps: Math.max(0, 120_000 + Math.sin(t / 3) * 90_000)
          })
        }
      }
      if (key === 'listMemories') {
        const cats = ['Coding style', 'Tooling', 'Workflow', 'Languages', 'Architecture', 'About me']
        const sample = Array.from({ length: 34 }, (_v, i) => ({
          id: 'm' + i, scope: 'global', category: cats[i % cats.length], content: 'Prefers pattern ' + i + ' when structuring services',
          confidence: 0.4 + ((i * 7) % 10) / 17, evidenceCount: 1 + (i % 9), firstSeenAt: 1, lastSeenAt: i, source: 'ai', enabled: i % 11 !== 0
        }))
        return () => Promise.resolve(sample)
      }
      if (key === 'readDirectory') {
        const names: Array<[string, 'file' | 'directory']> = [
          ['.github', 'directory'], ['cmd', 'directory'], ['internal', 'directory'], ['src', 'directory'], ['components', 'directory'],
          ['node_modules', 'directory'], ['docs', 'directory'], ['tests', 'directory'],
          ['main.go', 'file'], ['go.mod', 'file'], ['server.py', 'file'], ['index.ts', 'file'], ['App.tsx', 'file'], ['lib.rs', 'file'],
          ['Dockerfile', 'file'], ['package.json', 'file'], ['README.md', 'file'], ['.env', 'file'], ['.gitignore', 'file'],
          ['styles.css', 'file'], ['schema.sql', 'file'], ['deploy.sh', 'file'], ['logo.svg', 'file'], ['Makefile', 'file']
        ]
        return () => Promise.resolve({ entries: names.map(([name, type]) => ({ name, type, path: '/projects/aurora-api/' + name })) })
      }
      if (path.join('.') === 'window' && key === 'getState') {
        return () => Promise.resolve({ maximized: false, fullScreen: false, focused: true })
      }
      if (path.join('.') === 'simulator' && key === 'attach') {
        return () => Promise.resolve({ phase: 'live', message: 'Preview', deviceName: 'Bikorch iPhone', mode: 'screen', inputReady: true, rotation: 0 })
      }
      if (path.join('.') === 'agents' && key === 'list') {
        return () => {
          const now = Date.now()
          const t0 = (window as unknown as { __swarmT0?: number }).__swarmT0 ?? now
          const age = now - t0
          const mk = (id: string, label: string, kind: string, at: number, depth: number, doneAfter: number | null, tool: string) => ({
            id, parentToolUseId: null, depth, label, kind,
            status: doneAfter !== null && age > doneAfter ? 'done' : 'running',
            startedAt: t0 + at, updatedAt: doneAfter !== null && age > doneAfter ? t0 + doneAfter : now,
            activity: tool, toolCalls: 7
          })
          return Promise.resolve({ takenAt: now, agents: age < 0 ? [] : [
            mk('a1', 'Audit CLI onboarding', 'general-purpose', 0, 1, null, 'Read · src/main/cli/install-cli.ts'),
            mk('a2', 'Check CPU efficiency', 'Explore', 600, 1, 4000, 'Grep · useEffect'),
            mk('a3', 'Review IPC security', 'Explore', 1200, 1, null, 'Bash · rg assertTrustedMainWindow'),
            mk('a4', 'Write unit tests', 'general-purpose', 2500, 1, null, 'Edit · src/main/agents/subagents.ts'),
            mk('a5', 'Inspect worktree merge', 'Plan', 3200, 2, null, 'Read · src/main/git/isolation.ts')
          ] })
        }
      }
      if (/^on[A-Z]/.test(key)) return () => () => {}
      if (/^(list|get)[A-Z]/.test(key) && key !== 'getState') return () => Promise.resolve([])
      return mock([...path, key])
    },
    apply: () => noop()
  })
}
Object.assign(window, { api: mock([]) })
const search = new URLSearchParams(location.search)
if (search.get('still') === '1') Object.assign(window, { __forceStill: true })
void import('../../src/renderer/src/main')
if (search.get('project') === '1') {
  void import('../../src/renderer/stores/workspace-store').then(({ useWorkspaceStore }) => {
    setTimeout(() => {
      const store = useWorkspaceStore.getState()
      store.addProject('aurora-api', '/projects/aurora-api')
    }, 1500)
  })
}
if (search.get('bell') === '1') {
  setTimeout(() => document.querySelector<HTMLButtonElement>('button[title="Notifications"]')?.click(), 2000)
}
if (search.get('intel') === '1') {
  void import('../../src/renderer/stores/workspace-store').then(({ useWorkspaceStore }) => {
    setTimeout(() => {
      const store = useWorkspaceStore.getState()
      store.addProject('aurora-api', '/projects/aurora-api')
      setTimeout(() => {
        const id = useWorkspaceStore.getState().activeProjectId
        if (id) useWorkspaceStore.getState().selectLeftSidebar(id, 'memory')
      }, 800)
    }, 1500)
  })
}

if (search.get('swarm') === '1') {
  void Promise.all([import('../../src/renderer/stores/workspace-store'), import('../../src/renderer/stores/terminal-store')]).then(([{ useWorkspaceStore }, { useTerminalStore }]) => {
    setTimeout(() => {
      useWorkspaceStore.getState().addProject('aurora-api', '/projects/aurora-api')
      setTimeout(() => {
        useWorkspaceStore.getState().addPanel('claude', 'center')
        const state = useWorkspaceStore.getState()
        const id = state.activeProjectId
        const claude = id ? state.workspaces[id]?.panels.find((panel) => panel.type === 'claude') : undefined
        ;(window as unknown as { __swarmPanels?: string }).__swarmPanels = JSON.stringify(id ? state.workspaces[id]?.panels.map((panel) => panel.type) : [])
        ;(window as unknown as { __swarmT0?: number }).__swarmT0 = Date.now()
        if (claude) useTerminalStore.getState().setStatus(claude.id, 'busy')
      }, 800)
    }, 1500)
  })
}

if (search.get('sim')) {
  void import('../../src/renderer/stores/workspace-store').then(({ useWorkspaceStore }) => {
    setTimeout(() => {
      useWorkspaceStore.getState().addProject('aurora-api', '/projects/aurora-api')
      setTimeout(() => {
        const store = useWorkspaceStore.getState()
        const id = store.addPanel('ios-preview', 'right')
        if (search.get('sim') === 'hidden' && id) useWorkspaceStore.getState().setPanelHidden(id, true)
      }, 800)
    }, 1500)
  })
}
