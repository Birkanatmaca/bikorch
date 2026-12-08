import { useEffect, useState } from 'react'
import type { ResourceDiskSnapshot } from '@shared/contracts/resources'
import { formatBytes } from './charts'
import { usePolled, WidgetEmpty } from './widgets'

const TYPE_LABEL: Record<string, string> = {
  Browser: 'Main process',
  Tab: 'Windows and panels',
  GPU: 'Graphics',
  Utility: 'Helpers',
  'Pepper Plugin': 'Plugins'
}

/** Bikorch's own cost on this computer: memory and CPU per process group, and how much disk its data uses. */
export function BikorchWidget(): React.JSX.Element {
  const { data } = usePolled(() => window.api.resources.snapshot(), 4_000)
  const [disk, setDisk] = useState<ResourceDiskSnapshot | null>(null)
  // The disk scan walks the data folder, so it runs once per visit rather than on the poll.
  useEffect(() => {
    let alive = true
    void window.api.resources.diskSnapshot().then((value) => { if (alive) setDisk(value) }).catch(() => undefined)
    return () => { alive = false }
  }, [])

  if (!data) return <WidgetEmpty>Reading Bikorch…</WidgetEmpty>

  const groups = new Map<string, { kb: number; cpu: number; count: number }>()
  for (const process of data.electronProcesses) {
    const key = TYPE_LABEL[process.type] ?? process.type
    const group = groups.get(key) ?? { kb: 0, cpu: 0, count: 0 }
    group.kb += process.workingSetKb
    group.cpu += process.cpuPercent
    group.count += 1
    groups.set(key, group)
  }
  const rows = [...groups.entries()].sort((a, b) => b[1].kb - a[1].kb)
  const top = Math.max(1, ...rows.map(([, group]) => group.kb))
  const cpu = data.electronProcesses.reduce((sum, process) => sum + process.cpuPercent, 0)
  const sessions = data.ptyHost.runningSessions

  return (
    <div className="home-system">
      <div className="home-bk-stats">
        <div><small>Memory</small><strong>{formatBytes(data.electronWorkingSetKb * 1024)}</strong></div>
        <div><small>CPU</small><strong>{cpu.toFixed(1)}<em>%</em></strong></div>
        <div><small>Terminals</small><strong>{sessions}</strong></div>
        <div><small>App data</small><strong>{disk ? formatBytes(disk.appDataBytes) : '…'}</strong></div>
      </div>
      <div className="home-procs">
        <span className="home-procs-title">Where the memory goes</span>
        {rows.map(([label, group]) => (
          <div key={label} className="home-proc" title={`${group.count} process${group.count === 1 ? '' : 'es'}`}>
            <span className="home-proc-name">{label}{group.count > 1 ? ` ×${group.count}` : ''}</span>
            <span className="home-proc-bar"><i style={{ width: `${(group.kb / top) * 100}%` }} /></span>
            <span className="home-proc-value">{formatBytes(group.kb * 1024)}</span>
          </div>
        ))}
      </div>
      {disk && disk.browserCacheBytes > 0 && (
        <p className="home-care-note">Browser caches hold {formatBytes(disk.browserCacheBytes)}. System care can clear them.</p>
      )}
    </div>
  )
}
