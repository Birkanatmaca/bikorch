import { useMemo } from 'react'
import { LiveChart } from './LiveChart'
import { usePulse } from './pulse-feed'
import { formatBytes } from './charts'
import { WidgetEmpty } from './widgets'

const GOOD = '62 200 130'
const BAD = '235 72 88'
const CYAN = '150 142 148' // secondary series: quiet graphite
const UP = '112 106 111'
const AMBER = '224 168 60'
const INK = '236 230 232' // primary series: bone white

const rate = (value: number | null): string => (value === null ? '—' : `${formatBytes(value)}/s`)

function Readout({ label, value, tone, unit }: { label: string; value: string; tone: string; unit?: string }): React.JSX.Element {
  return (
    <span className="live-readout" style={{ ['--tone' as string]: tone }}>
      <small>{label}</small>
      <strong>{value}{unit && <em>{unit}</em>}</strong>
    </span>
  )
}

/** CPU + load, scrolling like a heart monitor. */
export function PulseWidget(): React.JSX.Element {
  const frames = usePulse()
  const cpu = useMemo(() => frames.map((frame) => frame.cpu), [frames])
  const load = useMemo(() => frames.map((frame) => frame.load), [frames])
  const last = frames[frames.length - 1]
  if (!last) return <WidgetEmpty>Waiting for the first beat…</WidgetEmpty>
  const peak = Math.max(...cpu.slice(-60))
  return (
    <div className="live-widget">
      <div className="live-readouts">
        <Readout label="CPU" value={String(last.cpu)} unit="%" tone={last.cpu > 85 ? BAD : INK} />
        <Readout label="Load" value={String(Math.round(last.load))} unit="%" tone={INK} />
        <Readout label="Peak 60s" value={String(peak)} unit="%" tone={peak > 85 ? AMBER : INK} />
      </div>
      <LiveChart
        series={[{ values: load, tone: UP }, { values: cpu, tone: last.cpu > 85 ? BAD : INK, fill: true }]}
        max={100}
      />
    </div>
  )
}

function heat(value: number): string {
  if (value > 85) return BAD
  if (value > 60) return AMBER
  if (value > 30) return INK
  return CYAN
}

/** One live bar per CPU core. */
export function CoresWidget(): React.JSX.Element {
  const frames = usePulse()
  const cores = frames[frames.length - 1]?.cores
  if (!cores) return <WidgetEmpty>Reading cores…</WidgetEmpty>
  return (
    <div className="live-cores" style={{ ['--cores' as string]: cores.length }}>
      {cores.map((value, index) => (
        <span key={index} className="live-core" title={`Core ${index + 1}: ${value}%`} style={{ ['--tone' as string]: heat(value) }}>
          <i style={{ height: `${Math.max(3, value)}%` }} />
          <b>{index + 1}</b>
        </span>
      ))}
    </div>
  )
}

/** Download and upload throughput. */
export function NetworkWidget(): React.JSX.Element {
  const frames = usePulse()
  const rx = useMemo(() => frames.map((frame) => frame.rx ?? 0), [frames])
  const tx = useMemo(() => frames.map((frame) => frame.tx ?? 0), [frames])
  const last = frames[frames.length - 1]
  if (!last) return <WidgetEmpty>Listening to the network…</WidgetEmpty>
  if (last.rx === null) return <WidgetEmpty>Network throughput is not available on this system.</WidgetEmpty>
  return (
    <div className="live-widget">
      <div className="live-readouts">
        <Readout label="↓ Down" value={rate(last.rx)} tone={INK} />
        <Readout label="↑ Up" value={rate(last.tx)} tone={CYAN} />
      </div>
      <LiveChart series={[{ values: rx, tone: INK, fill: true }, { values: tx, tone: UP }]} minMax={64 * 1024} />
    </div>
  )
}

/** Working agent sessions over time. */
export function AgentsWidget(): React.JSX.Element {
  const frames = usePulse()
  const agents = useMemo(() => frames.map((frame) => frame.agents), [frames])
  const last = frames[frames.length - 1]
  if (!last) return <WidgetEmpty>Waiting for the first beat…</WidgetEmpty>
  const peak = Math.max(...agents.slice(-60))
  return (
    <div className="live-widget">
      <div className="live-readouts">
        <Readout label="Working" value={String(last.agents)} unit="agents" tone={last.agents > 0 ? GOOD : INK} />
        <Readout label="Peak 60s" value={String(peak)} tone={INK} />
      </div>
      <LiveChart series={[{ values: agents, tone: INK, fill: true, step: true }]} minMax={3} />
    </div>
  )
}
