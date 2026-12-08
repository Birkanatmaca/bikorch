import { Suspense, lazy } from 'react'
import { type PanelType } from '@shared/types'
import type { PtyKind } from '@shared/contracts/pty'
import type { PtyLaunchMode } from '@shared/contracts/pty'
import { Loader2 } from 'lucide-react'

import { ClaudeSwarmFrame } from '@renderer/components/panels/ClaudeSwarmFrame'
import { IosDeviceSlot } from '@renderer/components/mobile-preview/PersistentIosDevice'
const TerminalView = lazy(() =>
  import('@renderer/components/terminal/TerminalView').then((m) => ({ default: m.TerminalView }))
)
const FileExplorerPanel = lazy(() =>
  import('@renderer/components/file-explorer/FileExplorerPanel').then((m) => ({
    default: m.FileExplorerPanel
  }))
)
const GitChangesPanel = lazy(() =>
  import('@renderer/components/git/GitChangesPanel').then((m) => ({ default: m.GitChangesPanel }))
)
const DiffViewerPanel = lazy(() =>
  import('@renderer/components/diff/DiffViewerPanel').then((m) => ({ default: m.DiffViewerPanel }))
)
const WebChatPanel = lazy(() =>
  import('@renderer/components/chatgpt/ChatGPTPanel').then((m) => ({ default: m.WebChatPanel }))
)
const LogsPanel = lazy(() =>
  import('@renderer/components/logs/LogsPanel').then((m) => ({ default: m.LogsPanel }))
)
const TasksPanel = lazy(() =>
  import('@renderer/components/tasks/TasksPanel').then((m) => ({ default: m.TasksPanel }))
)
const WorkspacePlayerPanel = lazy(() =>
  import('@renderer/components/music/WorkspacePlayerPanel').then((m) => ({
    default: m.WorkspacePlayerPanel
  }))
)
const WorkspaceTimerWidget = lazy(() =>
  import('@renderer/components/timer/WorkspaceTimerWidget').then((m) => ({
    default: m.WorkspaceTimerWidget
  }))
)
const BrowserPanel = lazy(() =>
  import('@renderer/components/browser/BrowserPanel').then((m) => ({ default: m.BrowserPanel }))
)
const MobilePreviewPanel = lazy(() =>
  import('@renderer/components/mobile-preview/MobilePreviewPanel').then((m) => ({
    default: m.MobilePreviewPanel
  }))
)

interface PanelContentProps {
  panelId: string
  type: PanelType
  launchMode?: PtyLaunchMode
  accountId?: string
  cliModel?: string
}

function panelTypeToPtyKind(type: PanelType): PtyKind | null {
  switch (type) {
    case 'terminal':
      return 'terminal'
    case 'claude':
      return 'claude'
    case 'cursor':
      return 'cursor'
    case 'gemini':
      return 'gemini'
    case 'antigravity':
      return 'antigravity'
    case 'codex':
      return 'codex'
    default:
      return null
  }
}

function PanelLoading(): React.JSX.Element {
  return (
    <div className="panel-loading flex h-full items-center justify-center gap-2" role="status">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden />
      <span className="text-xs text-text-secondary">Opening panel…</span>
    </div>
  )
}

function PlaceholderLines({ count = 4 }: { count?: number }): React.JSX.Element {
  return (
    <div className="space-y-2 p-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-2 rounded-sm bg-hover"
          style={{ width: `${60 + (i * 13) % 35}%`, opacity: 0.4 + (i % 3) * 0.15 }}
        />
      ))}
    </div>
  )
}

export function PanelContent({ panelId, type, launchMode, accountId, cliModel }: PanelContentProps): React.JSX.Element {
  const ptyKind = panelTypeToPtyKind(type)

  if (ptyKind) {
    const terminal = (
      <Suspense fallback={<PanelLoading />}>
        <TerminalView
          sessionId={panelId}
          kind={ptyKind}
          launchMode={launchMode}
          accountId={accountId}
          cliModel={cliModel}
        />
      </Suspense>
    )
    // Claude can start sub-agents; its frame shows them as nodes beside a compact terminal.
    return ptyKind === 'claude' ? <ClaudeSwarmFrame panelId={panelId}>{terminal}</ClaudeSwarmFrame> : terminal
  }

  switch (type) {
    case 'file-explorer':
      return (
        <Suspense fallback={<PanelLoading />}>
          <FileExplorerPanel />
        </Suspense>
      )
    case 'git-changes':
      return (
        <Suspense fallback={<PanelLoading />}>
          <GitChangesPanel />
        </Suspense>
      )
    case 'diff':
      return (
        <Suspense fallback={<PanelLoading />}>
          <DiffViewerPanel />
        </Suspense>
      )
    case 'chatgpt':
      return (
        <Suspense fallback={<PanelLoading />}>
          <WebChatPanel provider="chatgpt" />
        </Suspense>
      )
    case 'claude-chat':
      return (
        <Suspense fallback={<PanelLoading />}>
          <WebChatPanel provider="claude" />
        </Suspense>
      )
    case 'logs':
      return (
        <Suspense fallback={<PanelLoading />}>
          <LogsPanel />
        </Suspense>
      )
    case 'tasks':
      return (
        <Suspense fallback={<PanelLoading />}>
          <TasksPanel />
        </Suspense>
      )
    case 'player':
      return (
        <Suspense fallback={<PanelLoading />}>
          <div className="h-full min-h-0 overflow-hidden">
            <WorkspacePlayerPanel />
          </div>
        </Suspense>
      )
    case 'timer':
      return (
        <Suspense fallback={<PanelLoading />}>
          <div className="h-full min-h-0 overflow-hidden">
            <WorkspaceTimerWidget />
          </div>
        </Suspense>
      )
    case 'browser':
      return (
        <Suspense fallback={<PanelLoading />}>
          <BrowserPanel panelId={panelId} />
        </Suspense>
      )
    case 'mobile-preview':
      return (
        <Suspense fallback={<PanelLoading />}>
          <MobilePreviewPanel panelId={panelId} />
        </Suspense>
      )
    case 'ios-preview':
      // One screen for the whole app, so switching tabs never restarts the simulator.
      return <IosDeviceSlot />
    case 'android-preview':
      return (
        <Suspense fallback={<PanelLoading />}>
          <MobilePreviewPanel panelId={panelId} deviceId="android" />
        </Suspense>
      )
    default:
      return <PlaceholderLines />
  }
}
