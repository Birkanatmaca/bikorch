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
      if (/^on[A-Z]/.test(key)) return () => () => {}
      if (/^(list|get)[A-Z]/.test(key) && key !== 'getState') return () => Promise.resolve([])
      return mock([...path, key])
    },
    apply: () => noop()
  })
}
Object.assign(window, { api: mock([]) })
const search = new URLSearchParams(location.search)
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
