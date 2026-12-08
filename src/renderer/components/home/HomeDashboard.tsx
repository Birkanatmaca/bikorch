import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  CalendarDays,
  Bot,
  Gauge,
  Lightbulb,
  ListTodo,
  MessageSquare,
  Newspaper,
  Network,
  Cpu,
  FolderKanban,
  GitBranch,
  Plus,
  RotateCcw,
  Server,
  Sparkles,
  TerminalSquare,
  X,
  type LucideIcon
} from 'lucide-react'
import {
  DEFAULT_HOME_LAYOUT,
  HOME_GRID,
  HOME_WIDGETS,
  HOME_WIDGET_COPY,
  clampHomeRect,
  findHomeSpot,
  parseHomeLayout,
  type ClaudeActivity,
  type GitActivity,
  type HomeWidgetId,
  type HomeWidgetRect
} from '@shared/contracts/dashboard'
import { useTerminalStore } from '@renderer/stores/terminal-store'
import { cn } from '@renderer/lib/utils'
import { compactNumber, dayKey, streaks } from './charts'
import {
  ClaudeLimitsWidget,
  GitWidget,
  ProjectsWidget,
  ServersWidget,
  SessionsWidget,
  SystemWidget,
  TokensWidget,
  useClaudeActivity,
  useGitActivity
} from './widgets'
import { AgentsWidget, CoresWidget, NetworkWidget, PulseWidget } from './live-widgets'
import { NewsWidget, TasksWidget, TipsWidget } from './briefing-widgets'
import { ChatWidget } from './ChatWidget'
import { BikorchWidget } from './BikorchWidget'

const LAYOUT_KEY = 'bikorch.home.canvas.v5'

const WIDGET_ICON: Record<HomeWidgetId, LucideIcon> = {
  today: CalendarDays,
  pulse: Activity,
  cores: Gauge,
  network: Network,
  agents: Bot,
  claude: Sparkles,
  sessions: TerminalSquare,
  system: Cpu,
  servers: Server,
  tokens: Activity,
  git: GitBranch,
  projects: FolderKanban,
  tasks: ListTodo,
  tips: Lightbulb,
  news: Newspaper,
  chat: MessageSquare,
  bikorch: Gauge
}

const WIDGET_TONE: Record<HomeWidgetId, string> = {
  today: 'tone-violet',
  pulse: 'tone-violet',
  cores: 'tone-teal',
  network: 'tone-sky',
  agents: 'tone-violet',
  claude: 'tone-coral',
  sessions: 'tone-green',
  system: 'tone-teal',
  servers: 'tone-sky',
  tokens: 'tone-violet',
  git: 'tone-green',
  projects: 'tone-amber',
  tasks: 'tone-green',
  tips: 'tone-amber',
  news: 'tone-sky',
  chat: 'tone-coral',
  bikorch: 'tone-teal'
}

/** Default size when a hidden widget is added back. */
const ADD_SIZE: Record<HomeWidgetId, { w: number; h: number }> = {
  today: { w: 12, h: 2 },
  pulse: { w: 5, h: 3 },
  cores: { w: 3, h: 3 },
  network: { w: 4, h: 3 },
  agents: { w: 4, h: 3 },
  claude: { w: 3, h: 5 },
  sessions: { w: 6, h: 3 },
  system: { w: 3, h: 6 },
  servers: { w: 3, h: 4 },
  tokens: { w: 6, h: 4 },
  git: { w: 6, h: 3 },
  projects: { w: 3, h: 4 },
  tasks: { w: 4, h: 5 },
  tips: { w: 4, h: 5 },
  news: { w: 5, h: 6 },
  chat: { w: 4, h: 8 },
  bikorch: { w: 4, h: 4 }
}

function readLayout(): HomeWidgetRect[] {
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY)
    return raw ? parseHomeLayout(JSON.parse(raw)) : DEFAULT_HOME_LAYOUT
  } catch {
    return DEFAULT_HOME_LAYOUT
  }
}

function writeLayout(layout: HomeWidgetRect[]): void {
  try {
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout))
  } catch {
    // The canvas still works; the arrangement just is not remembered.
  }
}

/** Last `count` local days, oldest first. */
function lastDays(count: number): string[] {
  return Array.from({ length: count }, (_value, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (count - 1 - index))
    return dayKey(date)
  })
}

function Spark({ values }: { values: number[] }): React.JSX.Element {
  const max = Math.max(1, ...values)
  const step = 100 / Math.max(1, values.length - 1)
  const points = values.map((value, index) => `${(index * step).toFixed(2)},${(26 - (value / max) * 22).toFixed(2)}`)
  return (
    <svg className="hud-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden>
      <polygon points={`0,28 ${points.join(' ')} 100,28`} className="hud-spark-fill" />
      <polyline points={points.join(' ')} className="hud-spark-line" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Delta({ now, before }: { now: number; before: number }): React.JSX.Element | null {
  if (now === before) return <span className="hud-delta is-flat">= same as yesterday</span>
  const up = now > before
  return <span className={cn('hud-delta', up ? 'is-up' : 'is-down')}>{up ? '▲' : '▼'} {compactNumber(Math.abs(now - before))} vs yesterday</span>
}

function HudCell(props: { tone: string; label: string; value: string; unit?: string; spark?: number[]; foot: React.ReactNode }): React.JSX.Element {
  return (
    <div className={cn('hud-cell', props.tone)}>
      <small>{props.label}</small>
      <strong>{props.value}{props.unit && <em>{props.unit}</em>}</strong>
      <div className="hud-foot">{props.foot}</div>
      {props.spark && <Spark values={props.spark} />}
    </div>
  )
}

function TodayWidget({ activity, git }: { activity: ClaudeActivity | null; git: GitActivity | null }): React.JSX.Element {
  const sessions = useTerminalStore((state) => state.sessions)
  const days = useMemo(() => lastDays(14), [])
  const byDate = useMemo(() => new Map((activity?.days ?? []).map((day) => [day.date, day])), [activity])
  const working = Object.values(sessions).filter((status) => status === 'busy' || status === 'starting').length
  const open = Object.keys(sessions).length
  const prompts = days.map((date) => byDate.get(date)?.prompts ?? 0)
  const tokens = days.map((date) => byDate.get(date)?.outputTokens ?? 0)
  const commits = days.map((date) => git?.days[date] ?? 0)
  const weekCommits = commits.slice(-7).reduce((sum, value) => sum + value, 0)
  const streak = useMemo(
    () => streaks(Object.fromEntries((activity?.days ?? []).map((day) => [day.date, day.prompts]))),
    [activity]
  )
  const at = (list: number[], from: number): number => list[list.length - from] ?? 0
  const now = new Date()
  return (
    <div className="hud">
      <div className="hud-clock">
        <small>{now.toLocaleDateString(undefined, { weekday: 'long' })}</small>
        <strong>{now.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}</strong>
        <span className={cn('hud-status', working > 0 && 'is-live')}><i />{working > 0 ? 'AGENTS ACTIVE' : 'ALL QUIET'}</span>
      </div>
      <HudCell tone="tone-violet" label="Prompts today" value={String(at(prompts, 1))} spark={prompts} foot={<Delta now={at(prompts, 1)} before={at(prompts, 2)} />} />
      <HudCell tone="tone-teal" label="Output tokens" value={compactNumber(at(tokens, 1))} spark={tokens} foot={<Delta now={at(tokens, 1)} before={at(tokens, 2)} />} />
      <HudCell tone="tone-sky" label="Commits · 7d" value={String(weekCommits)} spark={commits} foot={<span className="hud-delta is-flat">{at(commits, 1)} today</span>} />
      <HudCell tone="tone-amber" label="Prompt streak" value={String(streak.current)} unit="days" foot={<span className="hud-delta is-flat">best {streak.longest}d</span>} />
      <HudCell tone="tone-green" label="Working now" value={String(working)} unit="agents" foot={<span className="hud-delta is-flat">{open} session{open === 1 ? '' : 's'} open</span>} />
    </div>
  )
}

/** Below this, a 12×12 canvas gets too cramped to read; widgets stack and scroll. */
const CANVAS_MIN = { width: 980, height: 560 }

type Layout = 'canvas' | 'stack'

type Gesture = { id: HomeWidgetId; kind: 'move' | 'resize'; startX: number; startY: number; origin: HomeWidgetRect }

/**
 * Home is a one-screen canvas of widgets on a 12×12 grid. Drag a widget by its
 * header, resize it from the corner, hide it with ×; the arrangement is saved.
 */
export function HomeDashboard(): React.JSX.Element {
  const [layout, setLayoutState] = useState<HomeWidgetRect[]>(readLayout)
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const canvasRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<Layout>('canvas')

  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const measure = (): void => {
      const { width, height } = node.getBoundingClientRect()
      setMode(width >= CANVAS_MIN.width && height >= CANVAS_MIN.height ? 'canvas' : 'stack')
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const activity = useClaudeActivity()
  const git = useGitActivity()

  const setLayout = (next: HomeWidgetRect[]): void => {
    setLayoutState(next)
    writeLayout(next)
  }

  // Pointer moves update the layout live; the result is saved on release.
  useEffect(() => {
    if (!gesture) return
    const onMove = (event: PointerEvent): void => {
      const box = canvasRef.current?.getBoundingClientRect()
      if (!box) return
      const dx = Math.round((event.clientX - gesture.startX) / (box.width / HOME_GRID.columns))
      const dy = Math.round((event.clientY - gesture.startY) / (box.height / HOME_GRID.rows))
      const { origin } = gesture
      const next = gesture.kind === 'move'
        ? clampHomeRect({ ...origin, x: origin.x + dx, y: origin.y + dy })
        : clampHomeRect({
          ...origin,
          w: Math.min(HOME_GRID.columns - origin.x, origin.w + dx),
          h: Math.min(HOME_GRID.rows - origin.y, origin.h + dy)
        })
      setLayoutState((current) => current.map((rect) => (rect.id === gesture.id ? next : rect)))
    }
    const onUp = (): void => {
      setGesture(null)
      setLayoutState((current) => {
        writeLayout(current)
        return current
      })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [gesture])

  const begin = (event: React.PointerEvent, id: HomeWidgetId, kind: Gesture['kind']): void => {
    if (event.button !== 0) return
    if (kind === 'move' && (event.target as HTMLElement).closest('button, input, select, a')) return
    event.preventDefault()
    const origin = layout.find((rect) => rect.id === id)
    if (!origin) return
    // The touched widget comes to the front.
    setLayoutState([...layout.filter((rect) => rect.id !== id), origin])
    setGesture({ id, kind, startX: event.clientX, startY: event.clientY, origin })
  }

  const hidden = HOME_WIDGETS.filter((id) => !layout.some((rect) => rect.id === id))

  const renderWidget = (id: HomeWidgetId): React.JSX.Element => {
    switch (id) {
      case 'today': return <TodayWidget activity={activity} git={git} />
      case 'pulse': return <PulseWidget />
      case 'cores': return <CoresWidget />
      case 'network': return <NetworkWidget />
      case 'agents': return <AgentsWidget />
      case 'claude': return <ClaudeLimitsWidget />
      case 'sessions': return <SessionsWidget />
      case 'system': return <SystemWidget />
      case 'servers': return <ServersWidget />
      case 'tokens': return <TokensWidget activity={activity} />
      case 'git': return <GitWidget git={git} activity={activity} />
      case 'projects': return <ProjectsWidget />
      case 'tasks': return <TasksWidget />
      case 'tips': return <TipsWidget />
      case 'news': return <NewsWidget />
      case 'chat': return <ChatWidget />
      case 'bikorch': return <BikorchWidget />
    }
  }

  const renderCard = (rect: HomeWidgetRect, onCanvas: boolean): React.JSX.Element => {
    const Icon = WIDGET_ICON[rect.id]
    const active = gesture?.id === rect.id
    return (
      <article
        key={rect.id}
        data-widget={rect.id}
        className={cn('home-widget', WIDGET_TONE[rect.id], active && 'is-active', onCanvas ? 'is-placed' : `is-stacked stack-${rect.id}`)}
        style={onCanvas ? {
          left: `${(rect.x / HOME_GRID.columns) * 100}%`,
          top: `${(rect.y / HOME_GRID.rows) * 100}%`,
          width: `${(rect.w / HOME_GRID.columns) * 100}%`,
          height: `${(rect.h / HOME_GRID.rows) * 100}%`
        } : undefined}
      >
        <div className="home-widget-card">
          <header
            className="home-widget-head"
            onPointerDown={onCanvas ? (event) => begin(event, rect.id, 'move') : undefined}
            title={onCanvas ? 'Drag to move' : undefined}
          >
            <span className="home-widget-icon"><Icon className="h-3.5 w-3.5" aria-hidden /></span>
            <h2 title={HOME_WIDGET_COPY[rect.id].description}>{HOME_WIDGET_COPY[rect.id].title}</h2>
            <button
              type="button"
              className="home-icon-button home-widget-hide"
              aria-label={`Hide ${HOME_WIDGET_COPY[rect.id].title}`}
              title="Hide"
              onClick={() => setLayout(layout.filter((item) => item.id !== rect.id))}
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </header>
          <div className="home-widget-body">{renderWidget(rect.id)}</div>
          {onCanvas && (
            <span className="home-resize" onPointerDown={(event) => begin(event, rect.id, 'resize')} title="Drag to resize" aria-hidden />
          )}
        </div>
      </article>
    )
  }

  // Stacked order follows the canvas: top to bottom, then left to right.
  const stacked = [...layout].sort((a, b) => a.y - b.y || a.x - b.x)

  return (
    <div ref={rootRef} className={cn('home-dashboard', gesture && 'is-arranging', `is-${mode}`)}>
      <div className="home-aurora" aria-hidden />
      {mode === 'stack' && (
        <div className="home-stack">{stacked.map((rect) => renderCard(rect, false))}</div>
      )}
      <div ref={canvasRef} className="home-canvas" hidden={mode !== 'canvas'}>
        {gesture && <div className="home-canvas-grid" aria-hidden />}
        {mode === 'canvas' && layout.map((rect) => renderCard(rect, true))}
        {layout.length === 0 && <p className="home-empty home-canvas-empty">Every widget is hidden. Add them back with the + button.</p>}
      </div>

      <div className="home-dock">
        {addOpen && hidden.length > 0 && (
          <div className="home-dock-menu" role="menu">
            {hidden.map((id) => {
              const Icon = WIDGET_ICON[id]
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  className="home-add-chip"
                  onClick={() => {
                    const size = ADD_SIZE[id]
                    const spot = findHomeSpot(layout, size.w, size.h)
                    setLayout([...layout, clampHomeRect({ id, ...size, ...spot })])
                    if (hidden.length === 1) setAddOpen(false)
                  }}
                >
                  <Icon className="h-3 w-3" aria-hidden />
                  {HOME_WIDGET_COPY[id].title}
                </button>
              )
            })}
          </div>
        )}
        <button
          type="button"
          className={cn('home-dock-button', addOpen && 'is-on')}
          disabled={hidden.length === 0}
          onClick={() => setAddOpen(!addOpen)}
          title={hidden.length === 0 ? 'All widgets are on Home' : 'Add a widget'}
          aria-label="Add a widget"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          {hidden.length > 0 && <span>{hidden.length}</span>}
        </button>
        <button
          type="button"
          className="home-dock-button"
          onClick={() => {
            setLayout(DEFAULT_HOME_LAYOUT)
            setAddOpen(false)
          }}
          title="Reset the layout"
          aria-label="Reset the layout"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  )
}
