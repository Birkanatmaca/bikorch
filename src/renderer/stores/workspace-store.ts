import { create } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import {
  type PanelDefinition,
  type PanelType,
  type PanelZone,
  type Project,
  type ProjectWorkspaceState,
  type WorkspaceLayout,
  PANEL_TYPE_LABELS,
  DEFAULT_LAYOUT,
  createDefaultPanels,
  sanitizeWorkspacePanels,
  normalizeLayoutForPanels,
  layoutAfterAddCenterPanel,
  clampOrchestratorRect,
  floatsOnCanvas,
  isWebChatPanel,
  floatingWidgetRect,
  floatingWidgetLimits,
  placeChatRect,
  DEFAULT_CHAT_RIGHT_SIZE,
  DEFAULT_DEVICE_RIGHT_SIZE,
  clampWorkspaceScale,
  type LeftSidebarView,
  WIDE_LEFT_SIDEBAR_VIEWS,
  WORKSPACE_SCALE_DEFAULT,
  WORKSPACE_SCALE_STEP,
  type OrchestratorRect,
  type TiledSplitSide,
  type WorkspaceCanvasMode,
  parseCanvasMode,
  isCanvasDevicePanel,
  type WorkspaceGridNode
} from '@shared/types'
import {
  insertPanelInGrid,
  isTiledWorkspace,
  removePanelFromGrid,
  splitGridPanel,
  swapGridPanels,
  tiledCenterPanelIds,
  updateGridSizes,
  buildLayoutGrid,
  buildEqualGrid,
  collectGridIds,
  emptyGridCellId,
  isEmptyGridCellId,
  layoutCellCount
} from '@shared/workspace-grid'
import { AI_ACCOUNT_KINDS, AI_ACCOUNT_LABELS } from '@shared/contracts/accounts'
import type { CliUsageKind } from '@shared/contracts/usage'
import type { WorkspaceIsolation } from '@shared/contracts/git'
import type { RemoteServer } from '@shared/contracts/servers'
import { focusTerminal } from '@renderer/lib/app-events'
import { useAiAccountsStore } from './ai-accounts-store'
import { endAgentSession, finalizeAgentSession, recordDeveloperEvent } from '@renderer/lib/developer-events'

const PTY_PANEL_TYPES = new Set<PanelType>([
  'terminal',
  'claude',
  'cursor',
  'gemini',
  'antigravity',
  'codex'
])

const AGENT_WORKTREE_TYPES = new Set<PanelType>([
  'claude',
  'cursor',
  'gemini',
  'antigravity',
  'codex'
])

const TILES_MIGRATION_KEY = 'bikorch.layout.tilesByDefault'

/**
 * Terminals used to open as small floating windows. Move saved workspaces to
 * auto tiles once; a user who picks Free again afterwards keeps it.
 */
function shouldMoveFreeLayoutsToTiles(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (window.localStorage.getItem(TILES_MIGRATION_KEY) === '1') return false
    window.localStorage.setItem(TILES_MIGRATION_KEY, '1')
    return true
  } catch {
    return false
  }
}

function pruneCenterGrid(
  node: WorkspaceGridNode | null | undefined,
  removedIds: Set<string>,
  mode?: WorkspaceCanvasMode
): WorkspaceGridNode | null {
  // Auto tile has no fixed cells: the remaining panels share the space evenly.
  if (parseCanvasMode(mode) === 'tiled') {
    return buildEqualGrid(collectGridIds(node).filter((id) => !removedIds.has(id) && !isEmptyGridCellId(id)))
  }
  const replaceRemoved = (current: WorkspaceGridNode | null): WorkspaceGridNode | null => {
    if (!current) return null
    if (current.type === 'leaf') {
      return removedIds.has(current.panelId) ? { type: 'leaf', panelId: emptyGridCellId(current.panelId) } : current
    }
    const left = replaceRemoved(current.children[0])
    const right = replaceRemoved(current.children[1])
    if (!left) return right
    if (!right) return left
    return { ...current, children: [left, right] }
  }
  return replaceRemoved(node ?? null)
}

function releasePanelIsolation(panel: PanelDefinition, projectRoot: string | null | undefined): void {
  if (PTY_PANEL_TYPES.has(panel.type) && typeof window !== 'undefined' && window.api?.pty) {
    void (async () => {
      if (AGENT_WORKTREE_TYPES.has(panel.type)) {
        await finalizeAgentSession(panel.id, null, 'closed')
      } else {
        endAgentSession(panel.id, null, 'closed')
      }
      await window.api.pty.kill({ sessionId: panel.id })
      if (
        panel.panelRole !== 'resolver' &&
        panel.worktreePath &&
        projectRoot &&
        AGENT_WORKTREE_TYPES.has(panel.type) &&
        window.api.git?.removeWorktree
      ) {
        await window.api.git.removeWorktree({
          projectRoot,
          worktreePath: panel.worktreePath,
          title: panel.title,
          mode: 'park'
        })
      }
    })()
    return
  }
  endAgentSession(panel.id, null, 'closed')
}

function noteProjectOpened(project: Project): void {
  if (!project.folderPath) return
  recordDeveloperEvent({
    type: 'project.opened',
    projectId: project.id,
    payload: { name: project.name, folderPath: project.folderPath }
  })
}

const WEB_CHAT_TYPES = ['chatgpt', 'claude-chat'] as const
/**
 * Panels that follow you across project tabs: open once, shown in every tab,
 * closed everywhere at once. The iOS device runs one simulator for the whole app.
 */
const CARRIED_TYPES = [...WEB_CHAT_TYPES, 'ios-preview'] as const
type CarriedPanelType = (typeof CARRIED_TYPES)[number]

function isCarriedPanel(type: PanelType | undefined): type is CarriedPanelType {
  return (CARRIED_TYPES as readonly string[]).includes(type ?? '')
}

function workspaceHasType(workspace: ProjectWorkspaceState | undefined, type: PanelType): boolean {
  return Boolean(workspace?.panels.some((panel) => panel.type === type))
}

function anyWorkspaceHasType(
  workspaces: Record<string, ProjectWorkspaceState>,
  type: PanelType
): boolean {
  return Object.values(workspaces).some((workspace) => workspaceHasType(workspace, type))
}

interface WorkspaceSnapshot {
  projects: Project[]
  activeProjectId: string | null
  workspaces: Record<string, ProjectWorkspaceState>
}

interface WorkspaceStore extends WorkspaceSnapshot {
  isHydrated: boolean
  homeVisible: boolean
  showHome: () => void

  hydrate: (snapshot: WorkspaceSnapshot) => void
  getSnapshot: () => WorkspaceSnapshot

  addProject: (name?: string, folderPath?: string | null) => string
  removeProject: (projectId: string) => void
  setActiveProject: (projectId: string) => void
  updateProject: (projectId: string, updates: Partial<Pick<Project, 'name' | 'folderPath'>>) => void
  reorderProjects: (fromIndex: number, toIndex: number) => void
  touchRecentProject: (projectId: string) => void
  ensureProjectWorkspace: (projectId: string, openSidebar?: boolean) => void
  carryWebChats: (projectId: string) => void
  closeWebChat: (type: CarriedPanelType) => void

  getActiveWorkspace: () => ProjectWorkspaceState | null
  openPlayerPanel: () => string
  openTimerPanel: () => string
  addPanel: (
    type: PanelType,
    zone?: PanelZone,
    rect?: OrchestratorRect,
    launchMode?: 'normal' | 'login',
    accountId?: string,
    titleOverride?: string,
    options?: {
      id?: string
      panelRole?: PanelDefinition['panelRole']
      cwdOverride?: string
      workspaceIsolation?: WorkspaceIsolation
      cliModel?: string
      serverId?: string
      remote?: PanelDefinition['remote']
    }
  ) => string
  openRemoteServer: (server: RemoteServer) => string
  syncServerPanels: (server: RemoteServer) => void
  closeServerPanels: (serverId: string) => void
  openResolverPanel: (kind: PanelType, title: string, cwdOverride: string) => string
  reopenAgentRun: (runId: string, kind: PanelType, title: string) => string
  renamePanel: (panelId: string, title: string) => void
  removePanel: (panelId: string) => void
  /** Hide or show a panel without closing it. */
  setPanelHidden: (panelId: string, hidden: boolean) => void
  removePanelsForAccount: (kind: CliUsageKind, accountId: string) => void
  closeOtherAccountCliPanels: (kind: CliUsageKind, keepAccountId: string) => void
  movePanel: (panelId: string, zone: PanelZone) => void
  updateLayout: (projectId: string, layout: Partial<WorkspaceLayout>) => void
  updateCenterPanelRect: (panelId: string, rect: OrchestratorRect) => void
  setCanvasMode: (mode: WorkspaceCanvasMode) => void
  swapTiledPanels: (firstId: string, secondId: string) => void
  splitTiledPanel: (panelId: string, side: TiledSplitSide) => string
  updateTiledSplitSizes: (path: number[], sizes: [number, number]) => void
  toggleSidebar: (projectId: string) => void
  collapseLeftSidebar: (projectId: string) => void
  selectLeftSidebar: (
    projectId: string,
    view: LeftSidebarView
  ) => void
  clearPanelLaunchMode: (panelId: string) => void
  markPanelLoginStarted: (panelId: string) => void
  setPanelWorktree: (panelId: string, worktreePath: string | null) => void
  setPanelIsolation: (panelId: string, isolation: WorkspaceIsolation) => void
  workspaceScale: number
  setWorkspaceScale: (scale: number) => void
  nudgeWorkspaceScale: (deltaSteps: number) => void
}

function createProject(name: string, folderPath: string | null = null): Project {
  return {
    id: uuidv4(),
    name,
    folderPath
  }
}

function createWorkspaceState(projectId: string): ProjectWorkspaceState {
  return {
    projectId,
    panels: createDefaultPanels(),
    layout: { ...DEFAULT_LAYOUT }
  }
}

export function createFallbackWorkspace(): WorkspaceSnapshot {
  return {
    projects: [],
    activeProjectId: null,
    workspaces: {}
  }
}

function getNextPanelTitle(type: PanelType, panels: PanelDefinition[]): string {
  const baseLabel = PANEL_TYPE_LABELS[type]
  const sameTypeCount = panels.filter((p) => p.type === type).length
  if (sameTypeCount === 0) return baseLabel
  return `${baseLabel} #${sameTypeCount + 1}`
}

function getDefaultZone(type: PanelType): PanelZone {
  switch (type) {
    case 'file-explorer':
      return 'left'
    case 'terminal':
    case 'claude':
    case 'cursor':
    case 'gemini':
    case 'antigravity':
    case 'codex':
    case 'git-changes':
    case 'player':
    case 'timer':
    case 'browser':
    case 'mobile-preview':
      return 'center'
    // Devices dock on the right, beside the terminals, like a side panel.
    case 'ios-preview':
    case 'android-preview':
      return 'right'
    case 'chatgpt':
    case 'claude-chat':
      return 'right'
    case 'diff':
      return 'right'
    default:
      return 'center'
  }
}

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  projects: [],
  activeProjectId: null,
  workspaces: {},
  isHydrated: false,
  // Home is the first screen on every launch.
  homeVisible: true,
  showHome: () => set({ homeVisible: true }),
  // Every launch starts at 100%; a zoom change lasts for this session only.
  workspaceScale: WORKSPACE_SCALE_DEFAULT,

  hydrate: (snapshot) => {
    const moveToTiles = shouldMoveFreeLayoutsToTiles()
    const workspaces = Object.fromEntries(
      Object.entries(snapshot.workspaces).map(([projectId, workspace]) => {
        // Devices used to float over the terminals; they now dock on the right.
        const panels = sanitizeWorkspacePanels(workspace.panels).map((panel) =>
          isCanvasDevicePanel(panel.type) && panel.zone === 'center' ? { ...panel, zone: 'right' as const } : panel
        )
        const mode = parseCanvasMode(workspace.layout.canvasMode)
        const savedIds = collectGridIds(workspace.layout.centerGrid)
        const layout = moveToTiles && mode === 'free'
          ? { ...workspace.layout, canvasMode: 'tiled' as const, centerGrid: buildEqualGrid(tiledCenterPanelIds(panels)) }
          : mode === 'tiled' && savedIds.some(isEmptyGridCellId)
            // Auto tile keeps no placeholder cells; older saves may have some.
            ? { ...workspace.layout, centerGrid: buildEqualGrid(savedIds.filter((id) => !isEmptyGridCellId(id))) }
            : workspace.layout
        return [
          projectId,
          {
            ...workspace,
            panels,
            // The sidebar docks beside the terminals now, so every launch starts with it open.
            layout: normalizeLayoutForPanels({ ...layout, leftCollapsed: false }, panels)
          }
        ]
      })
    )

    for (const project of snapshot.projects) {
      if (!workspaces[project.id]) {
        workspaces[project.id] = createWorkspaceState(project.id)
      }
    }

    set({
      projects: snapshot.projects,
      activeProjectId: snapshot.activeProjectId,
      workspaces,
      isHydrated: true
    })
    if (snapshot.activeProjectId) {
      get().ensureProjectWorkspace(snapshot.activeProjectId)
      get().carryWebChats(snapshot.activeProjectId)
    }
  },

  getSnapshot: () => {
    const { projects, activeProjectId, workspaces } = get()
    return { projects, activeProjectId, workspaces }
  },

  addProject: (name, folderPath = null) => {
    const project = createProject(name ?? `Project ${get().projects.length + 1}`, folderPath)
    set((state) => ({
      projects: [...state.projects, project],
      activeProjectId: project.id,
      homeVisible: false,
      workspaces: {
        ...state.workspaces,
        [project.id]: createWorkspaceState(project.id)
      }
    }))
    noteProjectOpened(project)
    return project.id
  },

  removeProject: (projectId) => {
    const workspace = get().workspaces[projectId]
    const projectRoot = get().projects.find((project) => project.id === projectId)?.folderPath
    workspace?.panels.forEach((panel) => releasePanelIsolation(panel, projectRoot))

    set((state) => {
      const projects = state.projects.filter((p) => p.id !== projectId)
      const { [projectId]: _, ...workspaces } = state.workspaces
      const activeProjectId =
        state.activeProjectId === projectId ? projects[0]?.id ?? null : state.activeProjectId
      return { projects, workspaces, activeProjectId }
    })
  },

  setActiveProject: (projectId) => {
    set({ activeProjectId: projectId, homeVisible: false })
    get().ensureProjectWorkspace(projectId)
    get().carryWebChats(projectId)
  },

  updateProject: (projectId, updates) => {
    const previous = get().projects.find((p) => p.id === projectId)
    set((state) => ({
      projects: state.projects.map((p) => (p.id === projectId ? { ...p, ...updates } : p))
    }))
    const next = get().projects.find((p) => p.id === projectId)
    if (next && updates.folderPath && updates.folderPath !== previous?.folderPath) {
      noteProjectOpened(next)
    }
  },

  reorderProjects: (fromIndex, toIndex) => {
    set((state) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.projects.length ||
        toIndex >= state.projects.length
      ) {
        return state
      }
      const projects = [...state.projects]
      const [moved] = projects.splice(fromIndex, 1)
      projects.splice(toIndex, 0, moved)
      return { projects }
    })
  },

  touchRecentProject: (projectId) => {
    set({ activeProjectId: projectId, homeVisible: false })
    get().ensureProjectWorkspace(projectId)
    get().carryWebChats(projectId)
  },

  ensureProjectWorkspace: (projectId, openSidebar = false) => {
    set((state) => {
      const existing = state.workspaces[projectId]
      const base = existing ?? createWorkspaceState(projectId)
      const panels = sanitizeWorkspacePanels(base.panels)
      let layout = normalizeLayoutForPanels(base.layout, panels)
      if (openSidebar) {
        layout = { ...layout, leftCollapsed: false }
      }

      return {
        workspaces: {
          ...state.workspaces,
          [projectId]: {
            ...base,
            panels,
            layout
          }
        }
      }
    })
  },

  getActiveWorkspace: () => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return null
    return workspaces[activeProjectId] ?? null
  },

  openPlayerPanel: () => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return ''
    const workspace = workspaces[activeProjectId]
    if (!workspace) return ''
    const existing = workspace.panels.find((panel) => panel.type === 'player')
    if (existing) {
      window.dispatchEvent(new CustomEvent('bikorch:focus-panel', { detail: existing.id }))
      return existing.id
    }
    return get().addPanel('player', 'center')
  },

  openTimerPanel: () => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return ''
    const workspace = workspaces[activeProjectId]
    if (!workspace) return ''
    const existing = workspace.panels.find((panel) => panel.type === 'timer')
    if (existing) {
      window.dispatchEvent(new CustomEvent('bikorch:focus-panel', { detail: existing.id }))
      return existing.id
    }
    return get().addPanel('timer', 'center')
  },

  addPanel: (type, zone, rect, launchMode, accountId, titleOverride, options) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return ''

    const workspace = workspaces[activeProjectId]
    if (!workspace) return ''
    if (get().homeVisible) set({ homeVisible: false })

    if (type === 'tasks') {
      get().selectLeftSidebar(activeProjectId, 'tasks')
      return ''
    }

    if (options?.id) {
      const existing = workspace.panels.find((panel) => panel.id === options.id)
      if (existing) {
        window.dispatchEvent(new CustomEvent('bikorch:focus-panel', { detail: existing.id }))
        return existing.id
      }
    }

    if (floatsOnCanvas(type) || isWebChatPanel(type)) {
      const existing = workspace.panels.find((panel) => panel.type === type)
      if (existing && isCanvasDevicePanel(type) && existing.zone !== 'right') {
        get().movePanel(existing.id, 'right')
      }
      if (existing) {
        window.dispatchEvent(new CustomEvent('bikorch:focus-panel', { detail: existing.id }))
        return existing.id
      }
    }

    const targetZone = zone ?? getDefaultZone(type)
    const hadRight = workspace.panels.some((p) => p.zone === 'right')
    const accountKind = AI_ACCOUNT_KINDS.includes(type as CliUsageKind)
      ? (type as CliUsageKind)
      : null
    const accountsState = useAiAccountsStore.getState()
    const activeAccountId = accountKind
      ? accountsState.activeAccountByKind[accountKind]
      : null
    const defaultAccountId = accountKind
      ? accountsState.accounts.find(
          (account) =>
            account.id === activeAccountId &&
            account.kind === accountKind &&
            account.profileReady
        )?.id ??
        accountsState.accounts.find(
          (account) => account.kind === accountKind && account.profileReady
        )?.id
      : undefined
    const panelAccountId = accountId ?? defaultAccountId
    const isolation =
      options?.workspaceIsolation ??
      (AGENT_WORKTREE_TYPES.has(type) ? ('isolated' as const) : undefined)
    const newPanel: PanelDefinition = {
      id: options?.id ?? uuidv4(),
      type,
      title: titleOverride?.trim() || getNextPanelTitle(type, workspace.panels),
      zone: targetZone,
      ...(launchMode === 'login' ? { launchMode: 'login' as const } : {}),
      ...(panelAccountId ? { accountId: panelAccountId } : {}),
      ...(options?.cliModel ? { cliModel: options.cliModel } : {}),
      ...(isolation ? { workspaceIsolation: isolation } : {}),
      ...(options?.panelRole ? { panelRole: options.panelRole } : {}),
      ...(options?.cwdOverride ? { cwdOverride: options.cwdOverride } : {}),
      ...(options?.id && AGENT_WORKTREE_TYPES.has(type) ? { agentRunId: options.id } : {}),
      ...(options?.serverId ? { serverId: options.serverId } : {}),
      ...(options?.remote ? { remote: options.remote } : {})
    }

    const panels = [...workspace.panels, newPanel]
    let nextLayout = normalizeLayoutForPanels(workspace.layout, panels)
    if (targetZone === 'right' && !hadRight) {
      nextLayout = {
        ...nextLayout,
        rightSize: isWebChatPanel(type)
          ? DEFAULT_CHAT_RIGHT_SIZE
          : isCanvasDevicePanel(type)
            ? DEFAULT_DEVICE_RIGHT_SIZE
          : nextLayout.rightSize >= 20
            ? nextLayout.rightSize
            : 36
      }
    }

    if (targetZone === 'center') {
      if (floatsOnCanvas(type) && !rect) {
        nextLayout = {
          ...nextLayout,
          centerPanelRects: {
            ...(nextLayout.centerPanelRects ?? {}),
            [newPanel.id]: floatingWidgetRect(type)
          }
        }
      } else if (isWebChatPanel(type) && !rect) {
        nextLayout = {
          ...nextLayout,
          centerPanelRects: {
            ...(nextLayout.centerPanelRects ?? {}),
            [newPanel.id]: placeChatRect()
          }
        }
      } else if (rect) {
        nextLayout = {
          ...nextLayout,
          centerPanelRects: {
            ...(nextLayout.centerPanelRects ?? {}),
            [newPanel.id]: clampOrchestratorRect(rect, floatingWidgetLimits(type))
          }
        }
      } else {
        const existingIds = workspace.panels
          .filter((p) => p.zone === 'center')
          .map((p) => p.id)
        nextLayout = {
          ...nextLayout,
          centerPanelRects: layoutAfterAddCenterPanel(
            existingIds,
            nextLayout.centerPanelRects ?? {},
            newPanel.id
          )
        }
      }
      if (isTiledWorkspace(nextLayout) && !floatsOnCanvas(type)) {
        nextLayout = {
          ...nextLayout,
          centerGrid: insertPanelInGrid(nextLayout.centerGrid ?? null, newPanel.id)
        }
      }
    }

    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          panels,
          layout: nextLayout
        }
      }
    })

    return newPanel.id
  },

  openRemoteServer: (server) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return ''
    const workspace = workspaces[activeProjectId]
    if (!workspace) return ''
    if (get().homeVisible) set({ homeVisible: false })
    get().syncServerPanels(server)

    const existing = get().workspaces[activeProjectId]?.panels.find((panel) => panel.serverId === server.id)
    if (existing) {
      window.dispatchEvent(new CustomEvent('bikorch:focus-panel', { detail: existing.id }))
      window.setTimeout(() => focusTerminal(existing.id), 60)
      return existing.id
    }

    const id = get().addPanel('terminal', 'center', undefined, undefined, undefined, server.name, {
      id: `srv-${activeProjectId}-${server.id}`.slice(0, 128),
      workspaceIsolation: 'shared',
      serverId: server.id,
      remote: { user: server.user, host: server.host, port: server.port }
    })
    if (id) window.setTimeout(() => focusTerminal(id), 60)
    return id
  },

  syncServerPanels: (server) => {
    const remote = { user: server.user, host: server.host, port: server.port }
    const { workspaces } = get()
    let changed = false
    const next = { ...workspaces }
    for (const [projectId, workspace] of Object.entries(workspaces)) {
      if (!workspace.panels.some((panel) => panel.serverId === server.id)) continue
      changed = true
      next[projectId] = {
        ...workspace,
        panels: workspace.panels.map((panel) =>
          panel.serverId === server.id ? { ...panel, title: server.name, remote } : panel
        )
      }
    }
    if (changed) set({ workspaces: next })
  },

  closeServerPanels: (serverId) => {
    const { workspaces, projects } = get()
    const next = { ...workspaces }
    let changed = false
    for (const [projectId, workspace] of Object.entries(workspaces)) {
      const removed = workspace.panels.filter((panel) => panel.serverId === serverId)
      if (removed.length === 0) continue
      changed = true
      const projectRoot = projects.find((project) => project.id === projectId)?.folderPath
      for (const panel of removed) releasePanelIsolation(panel, projectRoot)
      const removedIds = new Set(removed.map((panel) => panel.id))
      const centerPanelRects = { ...(workspace.layout.centerPanelRects ?? {}) }
      for (const id of removedIds) delete centerPanelRects[id]
      next[projectId] = {
        ...workspace,
        panels: workspace.panels.filter((panel) => panel.serverId !== serverId),
        layout: {
          ...workspace.layout,
          centerPanelRects,
          centerGrid: pruneCenterGrid(workspace.layout.centerGrid, removedIds, workspace.layout.canvasMode)
        }
      }
    }
    if (changed) set({ workspaces: next })
  },

  openResolverPanel: (kind, title, cwdOverride) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return ''
    const workspace = workspaces[activeProjectId]
    const existing = workspace?.panels.find(
      (panel) => panel.panelRole === 'resolver' && panel.cwdOverride === cwdOverride
    )
    if (existing) {
      window.dispatchEvent(new CustomEvent('bikorch:focus-panel', { detail: existing.id }))
      return existing.id
    }
    return get().addPanel(kind, 'center', undefined, undefined, undefined, title, {
      panelRole: 'resolver',
      cwdOverride,
      workspaceIsolation: 'shared'
    })
  },

  reopenAgentRun: (runId, kind, title) => {
    return get().addPanel(kind, 'center', undefined, undefined, undefined, title, {
      id: runId,
      panelRole: 'agent',
      workspaceIsolation: 'isolated'
    })
  },

  renamePanel: (panelId, title) => {
    const normalizedTitle = title.trim().slice(0, 120)
    if (!normalizedTitle) return

    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return

    const workspace = workspaces[activeProjectId]
    if (!workspace || !workspace.panels.some((panel) => panel.id === panelId)) return

    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          panels: workspace.panels.map((panel) =>
            panel.id === panelId ? { ...panel, title: normalizedTitle } : panel
          )
        }
      }
    })
  },

  carryWebChats: (projectId) => {
    const workspace = get().workspaces[projectId]
    if (!workspace) return
    for (const type of CARRIED_TYPES) {
      if (workspaceHasType(workspace, type)) continue
      if (!anyWorkspaceHasType(get().workspaces, type)) continue
      get().addPanel(type, 'right')
    }
  },

  closeWebChat: (type) => {
    const { workspaces } = get()
    let changed = false
    const nextWorkspaces: Record<string, ProjectWorkspaceState> = {}

    for (const [projectId, workspace] of Object.entries(workspaces)) {
      const removedIds = new Set(
        workspace.panels.filter((panel) => panel.type === type).map((panel) => panel.id)
      )
      if (removedIds.size === 0) {
        nextWorkspaces[projectId] = workspace
        continue
      }
      changed = true
      const centerPanelRects = Object.fromEntries(
        Object.entries(workspace.layout.centerPanelRects ?? {}).filter(
          ([panelId]) => !removedIds.has(panelId)
        )
      )
      const nextPanels = workspace.panels.filter((panel) => !removedIds.has(panel.id))
      nextWorkspaces[projectId] = {
        ...workspace,
        panels: nextPanels,
        layout: normalizeLayoutForPanels(
          {
            ...workspace.layout,
            centerPanelRects,
            centerGrid: pruneCenterGrid(workspace.layout.centerGrid, removedIds, workspace.layout.canvasMode)
          },
          nextPanels
        )
      }
    }

    if (changed) set({ workspaces: nextWorkspaces })
  },

  setPanelHidden: (panelId, hidden) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return
    const workspace = workspaces[activeProjectId]
    if (!workspace?.panels.some((panel) => panel.id === panelId && Boolean(panel.hidden) !== hidden)) return
    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          panels: workspace.panels.map((panel) => (panel.id === panelId ? { ...panel, hidden } : panel))
        }
      }
    })
  },

  removePanel: (panelId) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return

    const workspace = workspaces[activeProjectId]
    if (!workspace) return

    const removedPanel = workspace.panels.find((p) => p.id === panelId)
    if (removedPanel && isCarriedPanel(removedPanel.type)) {
      get().closeWebChat(removedPanel.type)
      return
    }
    const projectRoot = get().projects.find((project) => project.id === activeProjectId)?.folderPath
    if (removedPanel) releasePanelIsolation(removedPanel, projectRoot)

    const nextPanels = workspace.panels.filter((p) => p.id !== panelId)
    const { [panelId]: _removed, ...restRects } = workspace.layout.centerPanelRects ?? {}

    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          panels: nextPanels,
          layout: {
            ...workspace.layout,
            centerPanelRects: restRects,
            centerGrid: pruneCenterGrid(workspace.layout.centerGrid, new Set([panelId]), workspace.layout.canvasMode)
          }
        }
      }
    })
  },

  removePanelsForAccount: (kind, accountId) => {
    const { workspaces } = get()
    let changed = false
    const nextWorkspaces: Record<string, ProjectWorkspaceState> = {}

    for (const [projectId, workspace] of Object.entries(workspaces)) {
      const removedIds = new Set(
        workspace.panels
          .filter(
            (panel) =>
              panel.type === kind &&
              (kind === 'antigravity' || panel.accountId === accountId ||
                (kind !== 'cursor' && !panel.accountId))
          )
          .map((panel) => panel.id)
      )
      if (removedIds.size === 0) {
        nextWorkspaces[projectId] = workspace
        continue
      }

      changed = true
      const projectRoot = get().projects.find((project) => project.id === projectId)?.folderPath
      for (const panel of workspace.panels) {
        if (removedIds.has(panel.id)) releasePanelIsolation(panel, projectRoot)
      }
      const centerPanelRects = Object.fromEntries(
        Object.entries(workspace.layout.centerPanelRects ?? {}).filter(
          ([panelId]) => !removedIds.has(panelId)
        )
      )
      nextWorkspaces[projectId] = {
        ...workspace,
        panels: workspace.panels.filter((panel) => !removedIds.has(panel.id)),
        layout: {
          ...workspace.layout,
          centerPanelRects,
          centerGrid: pruneCenterGrid(workspace.layout.centerGrid, removedIds, workspace.layout.canvasMode)
        }
      }
    }

    if (changed) set({ workspaces: nextWorkspaces })
  },

  closeOtherAccountCliPanels: (kind, keepAccountId) => {
    const { workspaces } = get()
    let changed = false
    const nextWorkspaces: Record<string, ProjectWorkspaceState> = {}

    for (const [projectId, workspace] of Object.entries(workspaces)) {
      const removedIds = new Set(
        workspace.panels
          .filter((panel) => {
            if (panel.type !== kind) return false
            if (kind === 'antigravity') return true
            return Boolean(panel.accountId && panel.accountId !== keepAccountId)
          })
          .map((panel) => panel.id)
      )
      if (removedIds.size === 0) {
        nextWorkspaces[projectId] = workspace
        continue
      }

      changed = true
      const projectRoot = get().projects.find((project) => project.id === projectId)?.folderPath
      for (const panel of workspace.panels) {
        if (removedIds.has(panel.id)) releasePanelIsolation(panel, projectRoot)
      }
      const centerPanelRects = Object.fromEntries(
        Object.entries(workspace.layout.centerPanelRects ?? {}).filter(
          ([panelId]) => !removedIds.has(panelId)
        )
      )
      nextWorkspaces[projectId] = {
        ...workspace,
        panels: workspace.panels.filter((panel) => !removedIds.has(panel.id)),
        layout: {
          ...workspace.layout,
          centerPanelRects,
          centerGrid: pruneCenterGrid(workspace.layout.centerGrid, removedIds, workspace.layout.canvasMode)
        }
      }
    }

    if (changed) set({ workspaces: nextWorkspaces })
  },

  movePanel: (panelId, zone) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return

    const workspace = workspaces[activeProjectId]
    if (!workspace) return

    const current = workspace.panels.find((p) => p.id === panelId)
    let centerPanelRects = workspace.layout.centerPanelRects ?? {}

    if (zone === 'center' && current && current.zone !== 'center') {
      if (floatsOnCanvas(current.type)) {
        centerPanelRects = {
          ...centerPanelRects,
          [panelId]: floatingWidgetRect(current.type)
        }
      } else {
        const existingIds = workspace.panels
          .filter((p) => p.zone === 'center')
          .map((p) => p.id)
        centerPanelRects = layoutAfterAddCenterPanel(existingIds, centerPanelRects, panelId)
      }
    }

    if (zone !== 'center' && centerPanelRects[panelId]) {
      const { [panelId]: _removed, ...rest } = centerPanelRects
      centerPanelRects = rest
    }

    const nextPanels = workspace.panels.map((p) => (p.id === panelId ? { ...p, zone } : p))
    const hadRight = workspace.panels.some((p) => p.id !== panelId && p.zone === 'right')
    let nextLayout = {
      ...workspace.layout,
      centerPanelRects
    }
    if (zone === 'center' && current?.zone !== 'center' && !floatsOnCanvas(current?.type) && isTiledWorkspace(nextLayout)) {
      nextLayout = {
        ...nextLayout,
        centerGrid: insertPanelInGrid(nextLayout.centerGrid ?? null, panelId)
      }
    }
    if (zone !== 'center') {
      nextLayout = {
        ...nextLayout,
        centerGrid: pruneCenterGrid(nextLayout.centerGrid, new Set([panelId]), nextLayout.canvasMode)
      }
    }
    if (zone === 'right' && !hadRight) {
      nextLayout = {
        ...nextLayout,
        rightSize: isWebChatPanel(current?.type)
          ? DEFAULT_CHAT_RIGHT_SIZE
          : isCanvasDevicePanel(current?.type)
            ? DEFAULT_DEVICE_RIGHT_SIZE
            : (nextLayout.rightSize ?? 0) >= 20
            ? nextLayout.rightSize
            : 36
      }
    }

    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          panels: nextPanels,
          layout: nextLayout
        }
      }
    })
  },

  updateLayout: (projectId, layoutPartial) => {
    const workspace = get().workspaces[projectId]
    if (!workspace) return

    const nextLayout = { ...workspace.layout, ...layoutPartial }
    const unchanged = (
      Object.keys(layoutPartial) as Array<keyof WorkspaceLayout>
    ).every((key) => {
      if (key === 'centerPanelSizes' || key === 'centerPanelRects' || key === 'centerGrid') {
        return JSON.stringify(workspace.layout[key] ?? null) === JSON.stringify(nextLayout[key] ?? null)
      }
      return workspace.layout[key] === nextLayout[key]
    })

    if (unchanged) return

    set({
      workspaces: {
        ...get().workspaces,
        [projectId]: {
          ...workspace,
          layout: nextLayout
        }
      }
    })
  },

  updateCenterPanelRect: (panelId, rect) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return
    const workspace = workspaces[activeProjectId]
    if (!workspace) return

    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          layout: {
            ...workspace.layout,
            centerPanelRects: {
              ...(workspace.layout.centerPanelRects ?? {}),
              [panelId]: rect
            }
          }
        }
      }
    })
  },

  setCanvasMode: (mode) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return
    const workspace = workspaces[activeProjectId]
    if (!workspace) return

    const ids = tiledCenterPanelIds(workspace.panels)
    const emptyCells = Array.from(
      { length: Math.max(0, layoutCellCount(mode) - ids.length) },
      (_, index) => emptyGridCellId(`${mode}-${index}`)
    )
    const centerGrid =
      mode === 'free' ? (workspace.layout.centerGrid ?? null) : buildLayoutGrid([...ids, ...emptyCells], mode)

    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          layout: {
            ...workspace.layout,
            canvasMode: mode,
            centerGrid
          }
        }
      }
    })
  },

  swapTiledPanels: (firstId, secondId) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId || firstId === secondId) return
    const workspace = workspaces[activeProjectId]
    const grid = workspace?.layout.centerGrid
    if (!workspace || !grid) return

    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          layout: {
            ...workspace.layout,
            centerGrid: swapGridPanels(grid, firstId, secondId)
          }
        }
      }
    })
  },

  splitTiledPanel: (panelId, side) => {
    const { activeProjectId } = get()
    if (!activeProjectId) return ''
    const newId = get().addPanel('terminal', 'center')
    if (!newId) return ''

    const workspace = get().workspaces[activeProjectId]
    if (!workspace) return newId
    const stripped = removePanelFromGrid(workspace.layout.centerGrid ?? null, newId)
    const nextGrid = stripped
      ? splitGridPanel(stripped, panelId, side, newId)
      : insertPanelInGrid(null, newId)

    set({
      workspaces: {
        ...get().workspaces,
        [activeProjectId]: {
          ...workspace,
          layout: {
            ...workspace.layout,
            centerGrid: nextGrid
          }
        }
      }
    })
    return newId
  },

  updateTiledSplitSizes: (path, sizes) => {
    const { activeProjectId, workspaces } = get()
    if (!activeProjectId) return
    const workspace = workspaces[activeProjectId]
    const grid = workspace?.layout.centerGrid
    if (!workspace || !grid) return
    const next = updateGridSizes(grid, path, sizes)
    if (JSON.stringify(next) === JSON.stringify(grid)) return

    set({
      workspaces: {
        ...workspaces,
        [activeProjectId]: {
          ...workspace,
          layout: {
            ...workspace.layout,
            centerGrid: next
          }
        }
      }
    })
  },

  toggleSidebar: (projectId) => {
    let workspace = get().workspaces[projectId]
    if (!workspace) {
      get().ensureProjectWorkspace(projectId, true)
      workspace = get().workspaces[projectId]
    }
    if (!workspace) return

    const willExpand = workspace.layout.leftCollapsed ?? false
    let panels = workspace.panels

    if (willExpand) {
      panels = sanitizeWorkspacePanels(panels)
    }

    const nextCollapsed = !willExpand
    const layout = normalizeLayoutForPanels(
      { ...workspace.layout, leftCollapsed: nextCollapsed },
      panels
    )

    set({
      workspaces: {
        ...get().workspaces,
        [projectId]: {
          ...workspace,
          panels,
          layout
        }
      }
    })
  },

  collapseLeftSidebar: (projectId) => {
    const workspace = get().workspaces[projectId]
    if (!workspace || workspace.layout.leftCollapsed) return
    const panels = sanitizeWorkspacePanels(workspace.panels)
    const layout = normalizeLayoutForPanels(
      { ...workspace.layout, leftCollapsed: true },
      panels
    )
    set({
      workspaces: {
        ...get().workspaces,
        [projectId]: {
          ...workspace,
          panels,
          layout
        }
      }
    })
  },

  selectLeftSidebar: (projectId, view) => {
    let workspace = get().workspaces[projectId]
    if (!workspace) {
      get().ensureProjectWorkspace(projectId, true)
      workspace = get().workspaces[projectId]
    }
    if (!workspace) return

    const collapsed = workspace.layout.leftCollapsed ?? false
    const current = workspace.layout.leftSidebarView ?? 'files'

    if (!collapsed && current === view) {
      get().toggleSidebar(projectId)
      return
    }

    const panels = sanitizeWorkspacePanels(workspace.panels)
    const wideSidebarSize = 24
    const wide = (WIDE_LEFT_SIDEBAR_VIEWS as readonly string[]).includes(view)
    const nextLeftSize = wide
      ? Math.max(workspace.layout.leftSize ?? 14, wideSidebarSize)
      : workspace.layout.leftSize
    set({
      workspaces: {
        ...get().workspaces,
        [projectId]: {
          ...workspace,
          panels,
          layout: {
            ...workspace.layout,
            leftCollapsed: false,
            leftSidebarView: view,
            ...(wide && nextLeftSize !== workspace.layout.leftSize
              ? { leftSize: nextLeftSize }
              : {})
          }
        }
      }
    })
  },

  setPanelWorktree: (panelId, worktreePath) => {
    const { workspaces } = get()
    let changed = false
    const nextWorkspaces: Record<string, ProjectWorkspaceState> = {}
    for (const [projectId, workspace] of Object.entries(workspaces)) {
      if (!workspace.panels.some((panel) => panel.id === panelId)) {
        nextWorkspaces[projectId] = workspace
        continue
      }
      changed = true
      nextWorkspaces[projectId] = {
        ...workspace,
        panels: workspace.panels.map((panel) => {
          if (panel.id !== panelId) return panel
          if (worktreePath) return { ...panel, worktreePath }
          const { worktreePath: _removed, ...rest } = panel
          return rest
        })
      }
    }
    if (changed) set({ workspaces: nextWorkspaces })
  },

  setPanelIsolation: (panelId, isolation) => {
    const { workspaces } = get()
    if (isolation === 'shared' && Object.values(workspaces).some((workspace) =>
      workspace.panels.some((panel) => panel.id === panelId && panel.panelRole === 'secretary')
    )) return
    let changed = false
    const nextWorkspaces: Record<string, ProjectWorkspaceState> = {}
    for (const [projectId, workspace] of Object.entries(workspaces)) {
      if (!workspace.panels.some((panel) => panel.id === panelId)) {
        nextWorkspaces[projectId] = workspace
        continue
      }
      changed = true
      nextWorkspaces[projectId] = {
        ...workspace,
        panels: workspace.panels.map((panel) =>
          panel.id === panelId ? { ...panel, workspaceIsolation: isolation } : panel
        )
      }
    }
    if (changed) set({ workspaces: nextWorkspaces })
  },

  markPanelLoginStarted: (panelId) => {
    const { workspaces } = get()
    for (const [projectId, workspace] of Object.entries(workspaces)) {
      if (!workspace.panels.some((panel) => panel.id === panelId && panel.launchMode === 'login' && !panel.loginStarted)) continue
      set({ workspaces: { ...workspaces, [projectId]: {
        ...workspace,
        panels: workspace.panels.map((panel) => panel.id === panelId ? { ...panel, loginStarted: true } : panel)
      } } })
      return
    }
  },

  clearPanelLaunchMode: (panelId) => {
    const { workspaces } = get()
    for (const [projectId, workspace] of Object.entries(workspaces)) {
      if (!workspace.panels.some((panel) => panel.id === panelId && panel.launchMode)) continue
      set({ workspaces: { ...workspaces, [projectId]: {
          ...workspace,
          panels: workspace.panels.map((candidate) => {
            if (candidate.id !== panelId) return candidate
            const { launchMode: _launchMode, loginStarted: _loginStarted, ...withoutLaunchMode } = candidate
            const account = useAiAccountsStore.getState().accounts.find((item) => item.id === candidate.accountId)
            if (account && candidate.title === `${AI_ACCOUNT_LABELS[account.kind]} · Sign in`) {
              return { ...withoutLaunchMode, title: `${AI_ACCOUNT_LABELS[account.kind]} · ${account.name}` }
            }
            return withoutLaunchMode
          })
      } } })
      return
    }
  },

  setWorkspaceScale: (scale) => {
    const next = clampWorkspaceScale(scale)
    if (next === get().workspaceScale) return
    set({ workspaceScale: next })
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'))
      })
    }
  },

  nudgeWorkspaceScale: (deltaSteps) => {
    get().setWorkspaceScale(get().workspaceScale + deltaSteps * WORKSPACE_SCALE_STEP)
  }
}))
