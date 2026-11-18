import type { PtyEvent, PtyKind } from '@shared/contracts/pty'
import type { CliTaskNotification } from '@shared/contracts/notifications'
import type { SecretaryEvent } from '@shared/contracts/secretary'
import { CliActivityTracker, mapProcessStatus } from '@renderer/lib/cli-activity'
import { focusWorkspacePanel } from '@renderer/lib/app-events'
import { findPanelProject, isWatchedCliPanel } from '@renderer/lib/project-activity'
import { useTerminalStore } from '@renderer/stores/terminal-store'
import { useWorkspaceStore } from '@renderer/stores/workspace-store'
import { useActivityAttentionStore } from '@renderer/stores/activity-attention-store'

const trackers = new Map<string, CliActivityTracker>()
let started = false
let unsubscribePty: (() => void) | null = null
let unsubscribeWorkspace: (() => void) | null = null

function panelKind(sessionId: string): PtyKind | null {
  const owner = findPanelProject(sessionId, useWorkspaceStore.getState().workspaces)
  if (!owner || !isWatchedCliPanel(owner.panel)) return null
  return owner.panel.type as PtyKind
}

function trackerFor(sessionId: string): CliActivityTracker {
  const existing = trackers.get(sessionId)
  if (existing) return existing
  const tracker = new CliActivityTracker({
    apply: (next) => {
      const current = useTerminalStore.getState().getStatus(sessionId)
      if (current === next) return
      useTerminalStore.getState().setStatus(sessionId, next)
    },
    getStatus: () => useTerminalStore.getState().getStatus(sessionId)
  })
  trackers.set(sessionId, tracker)
  return tracker
}

function dropTracker(sessionId: string): void {
  const tracker = trackers.get(sessionId)
  if (!tracker) return
  tracker.dispose()
  trackers.delete(sessionId)
}

function openFinishedCliTask(payload: CliTaskNotification): void {
  useWorkspaceStore.getState().setActiveProject(payload.projectId)
  useActivityAttentionStore.getState().clearProject(payload.projectId)
  if (payload.panelId.startsWith('secretary:')) return
  window.setTimeout(() => focusWorkspacePanel(payload.panelId), 40)
}

function handleSecretaryEvent(event: SecretaryEvent): void {
  const activeProjectId = useWorkspaceStore.getState().activeProjectId
  if (activeProjectId === event.projectId) return
  if (event.type !== 'run-report' && event.type !== 'run-failed' && event.type !== 'run-needs-user') return
  const project = useWorkspaceStore.getState().projects.find((item) => item.id === event.projectId)
  if (!project) return
  useActivityAttentionStore.getState().noteFinish({
    projectId: event.projectId,
    panelId: `secretary:${event.runId}`,
    projectName: project.name,
    title: 'Manager',
    outcome: event.type === 'run-report' ? 'done' : 'error'
  }, { notify: false }) // The notification feed already announces Manager outcomes.
}

function handlePtyEvent(event: PtyEvent): void {
  if (event.type === 'exit') {
    dropTracker(event.sessionId)
    const current = useTerminalStore.getState().getStatus(event.sessionId)
    if (current && current !== 'stopped') {
      useTerminalStore.getState().setStatus(event.sessionId, 'stopped')
    }
    return
  }

  const kind = panelKind(event.sessionId)
  if (!kind) {
    dropTracker(event.sessionId)
    return
  }

  if (event.type === 'data') {
    trackerFor(event.sessionId).feed(event.data)
    return
  }

  if (event.type === 'status') {
    if (event.status === 'stopped') return
    if (event.status === 'running' || event.status === 'starting') {
      const current = useTerminalStore.getState().getStatus(event.sessionId)
      if (current === 'busy' || current === 'waiting') return
    }
    useTerminalStore.getState().setStatus(
      event.sessionId,
      mapProcessStatus(kind, event.status),
      event.error
    )
  }
}

export function startPtyActivityWatch(): () => void {
  if (started) return () => {}
  started = true

  unsubscribePty = window.api?.pty?.onEvent(handlePtyEvent) ?? null
  const unsubscribeClicks = window.api?.notifications?.onClicked(openFinishedCliTask) ?? null
  const unsubscribeSecretary = window.api?.secretary?.onEvent(handleSecretaryEvent) ?? null
  unsubscribeWorkspace = useWorkspaceStore.subscribe((state, prev) => {
    if (state.activeProjectId && state.activeProjectId !== prev.activeProjectId) {
      useActivityAttentionStore.getState().clearProject(state.activeProjectId)
    }
    if (prev.homeVisible && !state.homeVisible && state.activeProjectId) {
      useActivityAttentionStore.getState().clearProject(state.activeProjectId)
    }
    if (state.workspaces !== prev.workspaces) {
      const live = new Set<string>()
      for (const workspace of Object.values(state.workspaces)) for (const panel of workspace.panels) live.add(panel.id)
      useActivityAttentionStore.getState().prune(live)
    }
    for (const project of prev.projects) {
      if (!state.projects.some((item) => item.id === project.id)) {
        useActivityAttentionStore.getState().clearProject(project.id)
      }
    }
  })

  // Coming back to the window counts as seeing the finished work in the open project.
  const markSeen = (): void => {
    const { activeProjectId, homeVisible } = useWorkspaceStore.getState()
    if (activeProjectId && !homeVisible && document.hasFocus()) {
      useActivityAttentionStore.getState().clearProject(activeProjectId)
    }
  }
  window.addEventListener('focus', markSeen)

  return () => {
    window.removeEventListener('focus', markSeen)
    started = false
    unsubscribePty?.()
    unsubscribePty = null
    unsubscribeClicks?.()
    unsubscribeSecretary?.()
    unsubscribeWorkspace?.()
    unsubscribeWorkspace = null
    for (const sessionId of trackers.keys()) dropTracker(sessionId)
  }
}
