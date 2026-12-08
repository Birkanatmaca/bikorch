import { API_KEYS_IPC } from '@shared/contracts/api-keys'
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  type ReadDirectoryRequest,
  type ReadDirectoryResponse,
  type ReadFileRequest,
  type ReadFileResponse,
  type SearchFilesRequest,
  type SearchFilesResponse,
  type WriteFileRequest,
  type WriteFileResponse,
  FILESYSTEM_IPC
} from '@shared/contracts/filesystem'
import {
  type GitDiffRequest,
  type GitDiffResponse,
  type GitCheckoutBranchRequest,
  type GitDiscardRequest,
  type GitFileRequest,
  type GitCommitRequest,
  type GitDiscoverRequest,
  type GitDiscoverResponse,
  type GitStatusRequest,
  type GitStatusResponse,
  type GitEnsureWorktreeRequest,
  type GitEnsureWorktreeResponse,
  type GitRemoveWorktreeRequest,
  type GitSessionSnapshot,
  type GitSessionSnapshotRequest,
  type IsolationDiffRequest,
  type IsolationFoldRequest,
  type IsolationFoldSession,
  type IsolationInspectRequest,
  type IsolationInspectResponse,
  type IsolationProjectRequest,
  type IsolationRunRequest,
  type GitAgentSessionNote,
  type WorktreeProvisionRequest,
  type WorktreeProvisionSettings,
  type WorktreeLocalFileName,
  type WorktreeSetupFailure,
  type AgentApplyPhaseEvent,
  GIT_IPC
} from '@shared/contracts/git'
import {
  type PersistedSnapshot,
  PERSISTENCE_IPC
} from '@shared/contracts/persistence'
import {
  type PtyCreateRequest,
  type PtyCreateResponse,
  type PtyEvent,
  type PtyKillRequest,
  type PtyResizeRequest,
  type PtyWriteRequest,
  PTY_IPC,
  CLI_IPC,
  type PtyKind
} from '@shared/contracts/pty'
import {
  type CliUsageRequest,
  type CliUsageResponse,
  USAGE_IPC
} from '@shared/contracts/usage'
import {
  LOGS_IPC,
  type AppLogEntry,
  type GetLogsRequest,
  type LogEvent
} from '@shared/contracts/logs'
import { WINDOW_IPC, type WindowChromeState } from '@shared/contracts/window'
import {
  AUTH_PROFILES_IPC,
  type AuthProfileRequest,
  type AuthProfileResult,
  type AuthProfileSummary,
  type SystemAuthDiscovery
} from '@shared/contracts/auth-profiles'
import {
  DEVELOPER_INTELLIGENCE_IPC,
  type AnalyzeMemoriesResult,
  type LearnMemoriesResult,
  type ClearTarget,
  type DeveloperEventInput,
  type DeveloperIntelligenceExportResult,
  type DeveloperIntelligenceSettings,
  type DeveloperIntelligenceStats,
  type DeveloperMemory,
  type DeveloperSkill,
  type SkillDraft,
  type SkillUpdate,
  type DeveloperMetrics,
  type MemoryContextPackage,
  type MemoryContextRequest,
  type MemoryDraft,
  type MemoryUpdate,
  type MetricsRequest,
  type PromptHistoryFilter,
  type PromptHistoryPage,
  type RecordPromptRequest,
  type RecordPromptResponse,
  type AgentSessionDetail,
  type AgentSessionListPage,
  type AgentSessionListRequest
} from '@shared/contracts/developer-intelligence'
import {
  MUSIC_IPC,
  type AddLinkResult,
  type CreatePlaylistRequest,
  type ImportTracksRequest,
  type ImportTracksResult,
  type MusicLibrarySummary,
  type MusicPlaybackSnapshot,
  type MusicPlaylist,
  type MusicSettings,
  type MusicStorageMode,
  type MusicTrack,
  type RecordPlayRequest,
  type RenamePlaylistRequest,
  type YouTubeSearchResult
} from '@shared/contracts/music'
import {
  MUSIC_DOWNLOAD_IPC,
  type AnalyzeResult,
  type DownloadEngineStatus,
  type EngineInstallResult,
  type DownloadEvent,
  type DownloadJob,
  type DownloadRequest,
  type DownloadSettings,
  type StartDownloadResult
} from '@shared/contracts/downloads'
import {
  AUTOMATION_IPC,
  type AutomationDefinition,
  type AutomationDraft,
  type AutomationEvent,
  type AutomationRun,
  type AutomationSettings,
  type AutomationStatusSummary
} from '@shared/contracts/automation'
import {
  SECRETARY_IPC,
  type DailyLearnView,
  type ManagerConnectionTest,
  type ManagerProviderPatch,
  type ManagerProviderSource,
  type SecretaryChatRequest,
  type SecretaryChatResponse,
  type SecretaryPlan,
  type SecretaryPlanRevisionRequest,
  type SecretaryPlanRequest,
  type SecretarySettings,
  type SecretaryThread,
  type SecretaryThreadCreateRequest,
  type SecretaryThreadDetail,
  type SecretaryMessageCursor,
  type SecretaryRun,
  type SecretaryRunAnswerRequest,
  type SecretaryRunCancelRequest,
  type SecretaryRunDispatchRequest,
  type SecretaryRunDispatchResult,
  type SecretaryRunPreparationResult,
  type SecretarySessionSummary,
  type SecretaryThreadDeleteRequest,
  type SecretaryThreadRenameRequest,
  type SecretaryEvent
} from '@shared/contracts/secretary'
import {
  NOTIFICATION_IPC,
  type CliTaskNotification
} from '@shared/contracts/notifications'
import {
  RESOURCES_IPC,
  type CacheAnalysis,
  type ResourceDiskSnapshot,
  type ResourceProcessSnapshot,
  type ResourceProfile
} from '@shared/contracts/resources'
import {
  DASHBOARD_IPC,
  type Briefing,
  type BriefingKind,
  type BriefingMode,
  type ClaudeActivity,
  type CleanupAdvice,
  type GitActivity,
  type PulseSample,
  type HomeChatEvent,
  type HomeChatInput,
  type HomeChatState,
  type SystemMetrics
} from '@shared/contracts/dashboard'
import { AGENTS_IPC, type SwarmSnapshot } from '@shared/contracts/agents'
import { SERVER_HEALTH_IPC, type ServerHealth } from '@shared/contracts/server-health'
import { STORAGE_IPC, type StorageAnalysis, type StorageCleanResult, type StorageReport } from '@shared/contracts/storage'
import {
  SIMULATOR_IPC,
  type SimulatorButton,
  type SimulatorClientEvent,
  type SimulatorKey,
  type SimulatorPointer,
  type SimulatorRotation,
  type SimulatorStatus,
  type SimulatorView
} from '@shared/contracts/simulator'

export interface MusicApi {
  library: {
    list: () => Promise<MusicTrack[]>
    importFiles: (mode?: MusicStorageMode) => Promise<ImportTracksResult & { canceled?: boolean }>
    importFolder: (mode?: MusicStorageMode) => Promise<ImportTracksResult & { canceled?: boolean }>
    importPaths: (request: ImportTracksRequest) => Promise<ImportTracksResult>
    remove: (trackId: string) => Promise<{ ok: boolean }>
    updateDuration: (trackId: string, durationMs: number) => Promise<{ ok: boolean }>
    summary: () => Promise<MusicLibrarySummary>
    search: (query: string) => Promise<MusicTrack[]>
  }
  favorites: {
    list: () => Promise<MusicTrack[]>
    toggle: (trackId: string) => Promise<{ favorited: boolean }>
  }
  history: {
    list: () => Promise<unknown[]>
    recordPlay: (request: RecordPlayRequest) => Promise<{ historyId: string | null }>
    recordListen: (historyId: string, listenedMs: number) => Promise<{ ok: true }>
  }
  playlists: {
    list: () => Promise<MusicPlaylist[]>
    create: (request: CreatePlaylistRequest) => Promise<MusicPlaylist | null>
    rename: (request: RenamePlaylistRequest) => Promise<{ ok: boolean }>
    delete: (playlistId: string) => Promise<{ ok: boolean }>
    addTracks: (playlistId: string, trackIds: string[]) => Promise<{ ok: true }>
    removeTrack: (playlistId: string, trackId: string) => Promise<{ ok: true }>
    reorder: (playlistId: string, trackIds: string[]) => Promise<{ ok: true }>
    getTracks: (playlistId: string) => Promise<MusicTrack[]>
  }
  queue: {
    get: () => Promise<string[]>
    set: (trackIds: string[]) => Promise<{ ok: true }>
    add: (trackIds: string[]) => Promise<{ ok: true }>
    remove: (trackId: string) => Promise<{ ok: true }>
    clear: () => Promise<{ ok: true }>
    reorder: (trackIds: string[]) => Promise<{ ok: true }>
  }
  getSettings: () => Promise<MusicSettings>
  updateSettings: (updates: Partial<MusicSettings>) => Promise<MusicSettings>
  getPlayback: () => Promise<MusicPlaybackSnapshot | null>
  savePlayback: (snapshot: MusicPlaybackSnapshot) => Promise<{ ok: true }>
  checkTrack: (trackId: string) => Promise<{ ok: boolean; reason?: string }>
  ensurePlayable: (
    trackId: string,
    force?: boolean
  ) => Promise<{ ok: true; converted: boolean; filePath: string } | { ok: false; error: string }>
  readPlayback: (
    trackId: string
  ) => Promise<{ ok: true; mime: string; data: Uint8Array } | { ok: false; error: string }>
  recentlyPlayed: () => Promise<MusicTrack[]>
  addLink: (url: string) => Promise<AddLinkResult>
  openExternal: (url: string) => Promise<{ ok: true } | { ok: false; error: string }>
  youtube: {
    search: (query: string) => Promise<YouTubeSearchResult>
  }
  downloads: {
    engineStatus: () => Promise<DownloadEngineStatus>
    installEngine: () => Promise<EngineInstallResult>
    analyze: (url: string) => Promise<AnalyzeResult>
    start: (request: DownloadRequest & { analysis?: { title?: string; creator?: string; sourceType?: string } }) => Promise<StartDownloadResult>
    list: () => Promise<DownloadJob[]>
    cancel: (jobId: string) => Promise<{ ok: boolean }>
    retry: (jobId: string) => Promise<{ ok: boolean; error?: string }>
    delete: (jobId: string) => Promise<{ ok: boolean; error?: string }>
    clearHistory: () => Promise<{ ok: true; removed: number }>
    getSettings: () => Promise<DownloadSettings>
    updateSettings: (updates: Partial<DownloadSettings>) => Promise<DownloadSettings>
    pickFolder: () => Promise<string | null>
    openFile: (jobId: string) => Promise<{ ok: boolean; error?: string }>
    openFolder: (jobId: string) => Promise<{ ok: boolean; error?: string }>
    openDir: () => Promise<{ ok: boolean; error?: string }>
    copyPath: (jobId: string) => Promise<{ ok: boolean; path?: string; error?: string }>
    onEvent: (callback: (event: DownloadEvent) => void) => () => void
  }
}

export interface ApiKeysApi {
  list: () => Promise<import('@shared/contracts/api-keys').ApiKeyRecord[]>
  add: (request: import('@shared/contracts/api-keys').ApiKeyAddRequest) => Promise<import('@shared/contracts/api-keys').ApiKeyResult>
  remove: (id: string) => Promise<import('@shared/contracts/api-keys').ApiKeyResult>
  rename: (id: string, label: string) => Promise<import('@shared/contracts/api-keys').ApiKeyResult>
  setManager: (id: string | null) => Promise<import('@shared/contracts/api-keys').ApiKeyResult>
  test: (id: string) => Promise<import('@shared/contracts/api-keys').ApiKeyTestResult>
  connectCli: (request: import('@shared/contracts/api-keys').ApiKeyConnectCliRequest) => Promise<AuthProfileResult>
}

export interface CliApi {
  detect: (kind: Exclude<PtyKind, 'terminal'>) => Promise<import('@shared/contracts/cli').CliDetection>
  install: (
    kind: Exclude<PtyKind, 'terminal'>,
    mode?: import('@shared/contracts/cli').CliInstallMode
  ) => Promise<import('@shared/contracts/cli').CliInstallResult>
  cancelInstall: (kind: Exclude<PtyKind, 'terminal'>) => Promise<boolean>
  uninstall: (kind: Exclude<PtyKind, 'terminal'>) => Promise<import('@shared/contracts/cli').CliUninstallResult>
  status: () => Promise<import('@shared/contracts/cli').CliSetupSnapshot>
}

export interface PtyApi {
  snapshot: (sessionId: string) => Promise<import('@shared/contracts/pty').PtySessionSnapshot | null>
  create: (request: PtyCreateRequest) => Promise<PtyCreateResponse>
  write: (request: PtyWriteRequest) => Promise<void>
  resize: (request: PtyResizeRequest) => Promise<void>
  kill: (request: PtyKillRequest) => Promise<void>
  onEvent: (callback: (event: PtyEvent) => void) => () => void
}

export interface FilesystemApi {
  readDirectory: (request: ReadDirectoryRequest) => Promise<ReadDirectoryResponse>
  readFile: (request: ReadFileRequest) => Promise<ReadFileResponse>
  writeFile: (request: WriteFileRequest) => Promise<WriteFileResponse>
  search: (request: SearchFilesRequest) => Promise<SearchFilesResponse>
}

export interface GitApi {
  setupInspect: (projectRoot: string) => Promise<import('@shared/contracts/git').GitSetupStatus>
  setupInit: (request: { projectRoot: string; name?: string; email?: string }) => Promise<{ ok: boolean; error?: string; status: import('@shared/contracts/git').GitSetupStatus }>
  setupInstallTools: () => Promise<{ ok: boolean; message: string }>
  discover: (request: GitDiscoverRequest) => Promise<GitDiscoverResponse>
  status: (request: GitStatusRequest) => Promise<GitStatusResponse>
  checkoutBranch: (request: GitCheckoutBranchRequest) => Promise<{ ok: true }>
  diff: (request: GitDiffRequest) => Promise<GitDiffResponse>
  discard: (request: GitDiscardRequest) => Promise<{ ok: true }>
  stage: (request: GitFileRequest) => Promise<{ ok: true }>
  unstage: (request: GitFileRequest) => Promise<{ ok: true }>
  stageAll: (request: GitStatusRequest) => Promise<{ ok: true }>
  unstageAll: (request: GitStatusRequest) => Promise<{ ok: true }>
  commit: (request: GitCommitRequest) => Promise<{ ok: true }>
  ensureWorktree: (request: GitEnsureWorktreeRequest) => Promise<GitEnsureWorktreeResponse>
  removeWorktree: (request: GitRemoveWorktreeRequest) => Promise<{ ok: true } | { ok: false; error: string }>
  sessionSnapshot: (request: GitSessionSnapshotRequest) => Promise<GitSessionSnapshot>
  inspectIsolation: (request: IsolationInspectRequest) => Promise<IsolationInspectResponse>
  foldIsolation: (request: IsolationFoldRequest) => Promise<IsolationFoldSession>
  syncIsolation: (request: IsolationProjectRequest) => Promise<IsolationFoldSession>
  acceptIsolation: (request: IsolationProjectRequest) => Promise<{ ok: true } | { ok: false; error: string }>
  abortIsolation: (request: IsolationProjectRequest) => Promise<{ ok: true }>
  isolationDiff: (request: IsolationDiffRequest) => Promise<GitDiffResponse>
  checkpointIsolation: (request: IsolationRunRequest) => Promise<{ ok: true; sha: string | null } | { ok: false; error: string }>
  discardIsolation: (request: IsolationRunRequest) => Promise<{ ok: true } | { ok: false; error: string }>
  noteAgentSession: (request: GitAgentSessionNote) => Promise<{ ok: true }>
  updateWorktreeProvision: (
    request: WorktreeProvisionRequest
  ) => Promise<{
    ok: true
    provision: WorktreeProvisionSettings
    availableLocalFiles: WorktreeLocalFileName[]
  }>
  retryWorktreeSetup: (
    request: IsolationProjectRequest
  ) => Promise<{ ok: boolean; setupError: WorktreeSetupFailure | null }>
  onApplyPhase: (callback: (event: AgentApplyPhaseEvent) => void) => () => void
}

export interface PersistenceApi {
  load: () => Promise<PersistedSnapshot>
  save: (snapshot: PersistedSnapshot) => Promise<void>
  onFlushRequest: (callback: (token: string) => void) => () => void
  finishFlush: (token: string) => void
}

export interface WindowApi {
  minimize: () => Promise<void>
  maximize: () => Promise<boolean>
  close: () => Promise<void>
  isMaximized: () => Promise<boolean>
  isFullScreen: () => Promise<boolean>
  getState: () => Promise<WindowChromeState>
  onStateChange: (callback: (state: WindowChromeState) => void) => () => void
  dragStart: () => void
  dragMove: () => void
  dragEnd: () => void
}

export interface UsageApi {
  read: (request?: CliUsageRequest) => Promise<CliUsageResponse>
}

export interface LogsApi {
  get: (request?: GetLogsRequest) => Promise<{ entries: AppLogEntry[] }>
  clear: () => Promise<{ ok: true }>
  onEvent: (callback: (event: LogEvent) => void) => () => void
}

export interface AuthProfilesApi {
  list: () => Promise<AuthProfileSummary[]>
  discoverSystem: () => Promise<SystemAuthDiscovery[]>
  importCurrent: (request: AuthProfileRequest) => Promise<AuthProfileResult>
  activate: (request: AuthProfileRequest) => Promise<AuthProfileResult>
  inspect: (request: AuthProfileRequest) => Promise<AuthProfileResult>
  logout: (request: AuthProfileRequest) => Promise<AuthProfileResult>
  remove: (request: AuthProfileRequest) => Promise<AuthProfileResult>
}

export interface DeveloperIntelligenceApi {
  recordEvent: (event: DeveloperEventInput) => Promise<{ ok: true; id: string | null }>
  recordPrompt: (request: RecordPromptRequest) => Promise<RecordPromptResponse>
  listPrompts: (filter?: PromptHistoryFilter) => Promise<PromptHistoryPage>
  deletePrompts: (ids: string[] | 'all') => Promise<{ removed: number }>
  getMetrics: (request: MetricsRequest) => Promise<DeveloperMetrics>
  listSkills: () => Promise<DeveloperSkill[]>
  createSkill: (draft: SkillDraft) => Promise<DeveloperSkill | null>
  updateSkill: (id: string, updates: SkillUpdate) => Promise<DeveloperSkill | null>
  deleteSkill: (id: string) => Promise<{ ok: boolean }>
  importSkill: () => Promise<{ ok: true; skills: DeveloperSkill[] } | { ok: false; canceled: true }>
  listMemories: () => Promise<DeveloperMemory[]>
  createMemory: (draft: MemoryDraft) => Promise<DeveloperMemory | null>
  updateMemory: (id: string, updates: MemoryUpdate) => Promise<DeveloperMemory | null>
  deleteMemory: (id: string) => Promise<{ ok: boolean }>
  getSettings: () => Promise<DeveloperIntelligenceSettings>
  updateSettings: (
    updates: Partial<DeveloperIntelligenceSettings>
  ) => Promise<DeveloperIntelligenceSettings>
  getStats: () => Promise<DeveloperIntelligenceStats>
  exportData: () => Promise<DeveloperIntelligenceExportResult>
  clear: (target: ClearTarget) => Promise<{ ok: true }>
  analyzeMemories: (request: MetricsRequest) => Promise<AnalyzeMemoriesResult>
  learnMemoriesWithAi: () => Promise<LearnMemoriesResult>
  getContext: (request?: MemoryContextRequest) => Promise<MemoryContextPackage>
  listSessions: (request?: AgentSessionListRequest) => Promise<AgentSessionListPage>
  getSession: (id: string) => Promise<AgentSessionDetail | null>
}

export interface AutomationApi {
  list: () => Promise<AutomationDefinition[]>
  get: (id: string) => Promise<AutomationDefinition | null>
  create: (draft: AutomationDraft) => Promise<AutomationDefinition>
  update: (id: string, patch: Partial<AutomationDraft>) => Promise<AutomationDefinition>
  remove: (id: string) => Promise<void>
  setEnabled: (id: string, enabled: boolean) => Promise<AutomationDefinition>
  runNow: (id: string) => Promise<AutomationRun>
  cancelRun: (runId: string) => Promise<void>
  listRuns: (automationId?: string) => Promise<AutomationRun[]>
  getSettings: () => Promise<AutomationSettings>
  updateSettings: (patch: Partial<AutomationSettings>) => Promise<AutomationSettings>
  getStatus: () => Promise<AutomationStatusSummary>
  onEvent: (callback: (event: AutomationEvent) => void) => () => void
}

export interface SecretaryApi {
  getSettings: () => Promise<SecretarySettings>
  saveKey: (key: string) => Promise<SecretarySettings>
  clearKey: () => Promise<SecretarySettings>
  resetUsage: () => Promise<SecretarySettings>
  updateSettings: (settings: { model?: string; provider?: ManagerProviderPatch }) => Promise<SecretarySettings>
  testConnection: (request: { source: ManagerProviderSource }) => Promise<ManagerConnectionTest>
  createPlan: (request: SecretaryPlanRequest) => Promise<SecretaryPlan>
  chat: (request: SecretaryChatRequest) => Promise<SecretaryChatResponse>
  getDailyLearn: () => Promise<DailyLearnView>
  listThreads: (projectId: string) => Promise<SecretaryThread[]>
  listSessions: (projectId: string) => Promise<SecretarySessionSummary[]>
  createThread: (request: SecretaryThreadCreateRequest) => Promise<SecretaryThread>
  renameThread: (request: SecretaryThreadRenameRequest) => Promise<SecretaryThread>
  deleteThread: (request: SecretaryThreadDeleteRequest) => Promise<{ id: string }>
  getThread: (threadId: string, before?: SecretaryMessageCursor) => Promise<SecretaryThreadDetail | null>
  listRuns: (projectId: string) => Promise<SecretaryRun[]>
  getRun: (runId: string) => Promise<SecretaryRun | null>
  approvePlan: (runId: string) => Promise<SecretaryRun>
  rejectPlan: (runId: string) => Promise<SecretaryRun>
  revisePlan: (request: SecretaryPlanRevisionRequest) => Promise<SecretaryRun>
  answerRun: (request: SecretaryRunAnswerRequest) => Promise<SecretaryRun>
  cancelRun: (request: SecretaryRunCancelRequest) => Promise<SecretaryRun>
  prepareRun: (request: SecretaryRunDispatchRequest) => Promise<SecretaryRunPreparationResult>
  failApprovedRun: (runId: string, reason: string) => Promise<SecretaryRun>
  dispatchRun: (request: SecretaryRunDispatchRequest) => Promise<SecretaryRunDispatchResult>
  onEvent: (callback: (event: SecretaryEvent) => void) => () => void
}

export interface NotificationsApi {
  showCliTask: (payload: CliTaskNotification) => Promise<{ ok: true } | { ok: false; error: string }>
  onClicked: (callback: (payload: CliTaskNotification) => void) => () => void
}

export interface ResourcesApi {
  getProfile: () => Promise<ResourceProfile>
  setProfile: (profile: ResourceProfile) => Promise<ResourceProfile>
  snapshot: () => Promise<ResourceProcessSnapshot>
  diskSnapshot: () => Promise<ResourceDiskSnapshot>
  clearBrowserCache: () => Promise<number>
  cacheAnalysis: () => Promise<CacheAnalysis>
  setCacheWarn: (megabytes: number) => Promise<CacheAnalysis>
  respondCache: (accept: boolean) => Promise<CacheAnalysis>
}

export interface AgentsApi {
  list: (folderPaths: string[]) => Promise<SwarmSnapshot>
}

export interface DashboardApi {
  system: () => Promise<SystemMetrics>
  /** Claude's cleanup advice for the latest storage scan. */
  cleanupAdvice: (mode: 'cached' | 'auto' | 'force') => Promise<CleanupAdvice | null>
  claudeActivity: () => Promise<ClaudeActivity>
  pulse: () => Promise<PulseSample>
  gitActivity: (force?: boolean) => Promise<GitActivity>
  briefing: <K extends BriefingKind>(kind: K, mode: BriefingMode) => Promise<Briefing<K>>
  chat: {
    history: () => Promise<HomeChatState>
    send: (input: HomeChatInput) => Promise<HomeChatState>
    image: (id: string) => Promise<string | null>
    stop: () => Promise<HomeChatState>
    reset: () => Promise<HomeChatState>
    onEvent: (callback: (event: HomeChatEvent) => void) => () => void
  }
}

export interface ServerHealthApi {
  check: (serverId: string, target: { user: string; host: string; port: number }) => Promise<ServerHealth>
}

export interface StorageApi {
  analyze: () => Promise<StorageAnalysis>
  scan: () => Promise<StorageReport>
  clean: (ids: string[]) => Promise<StorageCleanResult[]>
  reveal: (id: string) => Promise<void>
}

export interface SimulatorApi {
  attach: () => Promise<SimulatorStatus>
  detach: () => Promise<void>
  close: () => Promise<void>
  /** Turns the device (degrees clockwise); landscape for games. */
  rotate: (rotation: SimulatorRotation) => Promise<void>
  /** Whether the screen is on show, and its height in device pixels. */
  view: (view: SimulatorView) => Promise<void>
  /** An app was installed on a simulator, usually by an agent. */
  onAppInstalled: (callback: (udid: string) => void) => () => void
  pointer: (event: SimulatorPointer) => Promise<void>
  key: (event: SimulatorKey) => Promise<void>
  button: (button: SimulatorButton) => Promise<void>
  openAccessibility: () => Promise<void>
  onEvent: (callback: (event: SimulatorClientEvent) => void) => () => void
}

export interface AppApi {
  platform: NodeJS.Platform
  selectFolder: () => Promise<string | null>
  pty: PtyApi
  cli: CliApi
  fs: FilesystemApi
  git: GitApi
  persistence: PersistenceApi
  usage: UsageApi
  logs: LogsApi
  authProfiles: AuthProfilesApi
  apiKeys: ApiKeysApi
  window: WindowApi
  developerIntelligence: DeveloperIntelligenceApi
  music: MusicApi
  automation: AutomationApi
  secretary: SecretaryApi
  notifications: NotificationsApi
  resources: ResourcesApi
  storage: StorageApi
  serverHealth: ServerHealthApi
  dashboard: DashboardApi
  agents: AgentsApi
  simulator: SimulatorApi
}

const ptyApi: PtyApi = {
  snapshot: (sessionId) => ipcRenderer.invoke(PTY_IPC.SNAPSHOT, sessionId),
  create: (request) => ipcRenderer.invoke(PTY_IPC.CREATE, request),
  write: (request) => ipcRenderer.invoke(PTY_IPC.WRITE, request),
  resize: (request) => ipcRenderer.invoke(PTY_IPC.RESIZE, request),
  kill: (request) => ipcRenderer.invoke(PTY_IPC.KILL, request),
  onEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: PtyEvent): void => {
      callback(payload)
    }
    ipcRenderer.on(PTY_IPC.EVENT, listener)
    return () => {
      ipcRenderer.removeListener(PTY_IPC.EVENT, listener)
    }
  }
}

const cliApi: CliApi = {
  detect: (kind) => ipcRenderer.invoke(CLI_IPC.DETECT, kind),
  install: (kind, mode) => ipcRenderer.invoke(CLI_IPC.INSTALL, kind, mode ?? 'install'),
  cancelInstall: (kind) => ipcRenderer.invoke(CLI_IPC.CANCEL_INSTALL, kind),
  uninstall: (kind) => ipcRenderer.invoke(CLI_IPC.UNINSTALL, kind),
  status: () => ipcRenderer.invoke(CLI_IPC.STATUS)
}

const fsApi: FilesystemApi = {
  readDirectory: (request) => ipcRenderer.invoke(FILESYSTEM_IPC.READ_DIRECTORY, request),
  readFile: (request) => ipcRenderer.invoke(FILESYSTEM_IPC.READ_FILE, request),
  writeFile: (request) => ipcRenderer.invoke(FILESYSTEM_IPC.WRITE_FILE, request),
  search: (request) => ipcRenderer.invoke(FILESYSTEM_IPC.SEARCH, request)
}

const gitApi: GitApi = {
  setupInspect: (projectRoot) => ipcRenderer.invoke(GIT_IPC.SETUP_INSPECT, { projectRoot }),
  setupInit: (request) => ipcRenderer.invoke(GIT_IPC.SETUP_INIT, request),
  setupInstallTools: () => ipcRenderer.invoke(GIT_IPC.SETUP_INSTALL_TOOLS),
  discover: (request) => ipcRenderer.invoke(GIT_IPC.DISCOVER, request),
  status: (request) => ipcRenderer.invoke(GIT_IPC.STATUS, request),
  checkoutBranch: (request) => ipcRenderer.invoke(GIT_IPC.CHECKOUT_BRANCH, request),
  diff: (request) => ipcRenderer.invoke(GIT_IPC.DIFF, request),
  discard: (request) => ipcRenderer.invoke(GIT_IPC.DISCARD, request),
  stage: (request) => ipcRenderer.invoke(GIT_IPC.STAGE, request),
  unstage: (request) => ipcRenderer.invoke(GIT_IPC.UNSTAGE, request),
  stageAll: (request) => ipcRenderer.invoke(GIT_IPC.STAGE_ALL, request),
  unstageAll: (request) => ipcRenderer.invoke(GIT_IPC.UNSTAGE_ALL, request),
  commit: (request) => ipcRenderer.invoke(GIT_IPC.COMMIT, request),
  ensureWorktree: (request) => ipcRenderer.invoke(GIT_IPC.ENSURE_WORKTREE, request),
  removeWorktree: (request) => ipcRenderer.invoke(GIT_IPC.REMOVE_WORKTREE, request),
  sessionSnapshot: (request) => ipcRenderer.invoke(GIT_IPC.SESSION_SNAPSHOT, request),
  inspectIsolation: (request) => ipcRenderer.invoke(GIT_IPC.ISOLATION_INSPECT, request),
  foldIsolation: (request) => ipcRenderer.invoke(GIT_IPC.ISOLATION_FOLD, request),
  syncIsolation: (request) => ipcRenderer.invoke(GIT_IPC.ISOLATION_SYNC, request),
  acceptIsolation: (request) => ipcRenderer.invoke(GIT_IPC.ISOLATION_ACCEPT, request),
  abortIsolation: (request) => ipcRenderer.invoke(GIT_IPC.ISOLATION_ABORT, request),
  isolationDiff: (request) => ipcRenderer.invoke(GIT_IPC.ISOLATION_DIFF, request),
  checkpointIsolation: (request) => ipcRenderer.invoke(GIT_IPC.ISOLATION_CHECKPOINT, request),
  discardIsolation: (request) => ipcRenderer.invoke(GIT_IPC.ISOLATION_DISCARD, request),
  noteAgentSession: (request) => ipcRenderer.invoke(GIT_IPC.AGENT_SESSION_NOTE, request),
  updateWorktreeProvision: (request) => ipcRenderer.invoke(GIT_IPC.WORKTREE_PROVISION, request),
  retryWorktreeSetup: (request) => ipcRenderer.invoke(GIT_IPC.WORKTREE_SETUP_RETRY, request),
  onApplyPhase: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: AgentApplyPhaseEvent): void => {
      callback(payload)
    }
    ipcRenderer.on(GIT_IPC.APPLY_PHASE, listener)
    return () => {
      ipcRenderer.removeListener(GIT_IPC.APPLY_PHASE, listener)
    }
  }
}

const persistenceApi: PersistenceApi = {
  load: () => ipcRenderer.invoke(PERSISTENCE_IPC.LOAD),
  save: (snapshot) => ipcRenderer.invoke(PERSISTENCE_IPC.SAVE, snapshot),
  onFlushRequest: (callback) => {
    const listener = (_event: IpcRendererEvent, token: unknown): void => {
      if (typeof token === 'string') callback(token)
    }
    ipcRenderer.on(PERSISTENCE_IPC.FLUSH_REQUEST, listener)
    return () => ipcRenderer.removeListener(PERSISTENCE_IPC.FLUSH_REQUEST, listener)
  },
  finishFlush: (token) => ipcRenderer.send(PERSISTENCE_IPC.FLUSH_COMPLETE, token)
}

const usageApi: UsageApi = {
  read: (request) => ipcRenderer.invoke(USAGE_IPC.READ, request)
}

const logsApi: LogsApi = {
  get: (request) => ipcRenderer.invoke(LOGS_IPC.GET, request),
  clear: () => ipcRenderer.invoke(LOGS_IPC.CLEAR),
  onEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: LogEvent): void => {
      callback(payload)
    }
    ipcRenderer.on(LOGS_IPC.EVENT, listener)
    return () => {
      ipcRenderer.removeListener(LOGS_IPC.EVENT, listener)
    }
  }
}

const apiKeysApi: ApiKeysApi = {
  list: () => ipcRenderer.invoke(API_KEYS_IPC.LIST),
  add: (request) => ipcRenderer.invoke(API_KEYS_IPC.ADD, request),
  remove: (id) => ipcRenderer.invoke(API_KEYS_IPC.REMOVE, id),
  rename: (id, label) => ipcRenderer.invoke(API_KEYS_IPC.RENAME, id, label),
  setManager: (id) => ipcRenderer.invoke(API_KEYS_IPC.SET_MANAGER, id),
  test: (id) => ipcRenderer.invoke(API_KEYS_IPC.TEST, id),
  connectCli: (request) => ipcRenderer.invoke(API_KEYS_IPC.CONNECT_CLI, request)
}

const authProfilesApi: AuthProfilesApi = {
  list: () => ipcRenderer.invoke(AUTH_PROFILES_IPC.LIST),
  discoverSystem: () => ipcRenderer.invoke(AUTH_PROFILES_IPC.DISCOVER_SYSTEM),
  importCurrent: (request) => ipcRenderer.invoke(AUTH_PROFILES_IPC.IMPORT_CURRENT, request),
  activate: (request) => ipcRenderer.invoke(AUTH_PROFILES_IPC.ACTIVATE, request),
  inspect: (request) => ipcRenderer.invoke(AUTH_PROFILES_IPC.INSPECT, request),
  logout: (request) => ipcRenderer.invoke(AUTH_PROFILES_IPC.LOGOUT, request),
  remove: (request) => ipcRenderer.invoke(AUTH_PROFILES_IPC.REMOVE, request)
}

const windowApi: WindowApi = {
  minimize: () => ipcRenderer.invoke(WINDOW_IPC.MINIMIZE),
  maximize: () => ipcRenderer.invoke(WINDOW_IPC.MAXIMIZE),
  close: () => ipcRenderer.invoke(WINDOW_IPC.CLOSE),
  isMaximized: () => ipcRenderer.invoke(WINDOW_IPC.IS_MAXIMIZED),
  isFullScreen: () => ipcRenderer.invoke(WINDOW_IPC.IS_FULL_SCREEN),
  getState: () => ipcRenderer.invoke(WINDOW_IPC.GET_STATE),
  onStateChange: (callback) => {
    const listener = (_event: IpcRendererEvent, state: WindowChromeState): void => {
      callback(state)
    }
    ipcRenderer.on(WINDOW_IPC.STATE_CHANGED, listener)
    return () => {
      ipcRenderer.removeListener(WINDOW_IPC.STATE_CHANGED, listener)
    }
  },
  dragStart: () => ipcRenderer.send(WINDOW_IPC.DRAG_START),
  dragMove: () => ipcRenderer.send(WINDOW_IPC.DRAG_MOVE),
  dragEnd: () => ipcRenderer.send(WINDOW_IPC.DRAG_END)
}

const developerIntelligenceApi: DeveloperIntelligenceApi = {
  recordEvent: (event) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.RECORD_EVENT, event),
  recordPrompt: (request) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.RECORD_PROMPT, request),
  listPrompts: (filter) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.LIST_PROMPTS, filter ?? {}),
  deletePrompts: (ids) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.DELETE_PROMPTS, ids),
  getMetrics: (request) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.GET_METRICS, request),
  listSkills: () => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.LIST_SKILLS),
  createSkill: (draft) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.CREATE_SKILL, draft),
  updateSkill: (id, updates) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.UPDATE_SKILL, { id, updates }),
  deleteSkill: (id) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.DELETE_SKILL, id),
  importSkill: () => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.IMPORT_SKILL),
  listMemories: () => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.LIST_MEMORIES),
  createMemory: (draft) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.CREATE_MEMORY, draft),
  updateMemory: (id, updates) =>
    ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.UPDATE_MEMORY, { id, updates }),
  deleteMemory: (id) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.DELETE_MEMORY, id),
  getSettings: () => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.GET_SETTINGS),
  updateSettings: (updates) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.UPDATE_SETTINGS, updates),
  getStats: () => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.GET_STATS),
  exportData: () => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.EXPORT),
  clear: (target) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.CLEAR, target),
  analyzeMemories: (request) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.ANALYZE, request),
  learnMemoriesWithAi: () => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.LEARN_WITH_AI),
  getContext: (request) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.GET_CONTEXT, request ?? {}),
  listSessions: (request) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.LIST_SESSIONS, request ?? {}),
  getSession: (id) => ipcRenderer.invoke(DEVELOPER_INTELLIGENCE_IPC.GET_SESSION, id)
}

const musicApi: MusicApi = {
  library: {
    list: () => ipcRenderer.invoke(MUSIC_IPC.LIBRARY_LIST),
    importFiles: (mode) => ipcRenderer.invoke(MUSIC_IPC.LIBRARY_IMPORT_FILES, mode ?? null),
    importFolder: (mode) => ipcRenderer.invoke(MUSIC_IPC.LIBRARY_IMPORT_FOLDER, mode ?? null),
    importPaths: (request) => ipcRenderer.invoke(MUSIC_IPC.LIBRARY_IMPORT_PATHS, request),
    remove: (trackId) => ipcRenderer.invoke(MUSIC_IPC.LIBRARY_REMOVE, trackId),
    updateDuration: (trackId, durationMs) =>
      ipcRenderer.invoke(MUSIC_IPC.LIBRARY_UPDATE_DURATION, { trackId, durationMs }),
    summary: () => ipcRenderer.invoke(MUSIC_IPC.LIBRARY_SUMMARY),
    search: (query) => ipcRenderer.invoke(MUSIC_IPC.SEARCH, query)
  },
  favorites: {
    list: () => ipcRenderer.invoke(MUSIC_IPC.FAVORITES_LIST),
    toggle: (trackId) => ipcRenderer.invoke(MUSIC_IPC.FAVORITES_TOGGLE, trackId)
  },
  history: {
    list: () => ipcRenderer.invoke(MUSIC_IPC.HISTORY_LIST),
    recordPlay: (request) => ipcRenderer.invoke(MUSIC_IPC.HISTORY_RECORD_PLAY, request),
    recordListen: (historyId, listenedMs) =>
      ipcRenderer.invoke(MUSIC_IPC.HISTORY_RECORD_LISTEN, { historyId, listenedMs })
  },
  playlists: {
    list: () => ipcRenderer.invoke(MUSIC_IPC.PLAYLISTS_LIST),
    create: (request) => ipcRenderer.invoke(MUSIC_IPC.PLAYLISTS_CREATE, request),
    rename: (request) => ipcRenderer.invoke(MUSIC_IPC.PLAYLISTS_RENAME, request),
    delete: (playlistId) => ipcRenderer.invoke(MUSIC_IPC.PLAYLISTS_DELETE, playlistId),
    addTracks: (playlistId, trackIds) =>
      ipcRenderer.invoke(MUSIC_IPC.PLAYLISTS_ADD_TRACKS, { playlistId, trackIds }),
    removeTrack: (playlistId, trackId) =>
      ipcRenderer.invoke(MUSIC_IPC.PLAYLISTS_REMOVE_TRACK, { playlistId, trackId }),
    reorder: (playlistId, trackIds) =>
      ipcRenderer.invoke(MUSIC_IPC.PLAYLISTS_REORDER, { playlistId, trackIds }),
    getTracks: (playlistId) => ipcRenderer.invoke(MUSIC_IPC.PLAYLISTS_GET_TRACKS, playlistId)
  },
  queue: {
    get: () => ipcRenderer.invoke(MUSIC_IPC.QUEUE_GET),
    set: (trackIds) => ipcRenderer.invoke(MUSIC_IPC.QUEUE_SET, { trackIds }),
    add: (trackIds) => ipcRenderer.invoke(MUSIC_IPC.QUEUE_ADD, { trackIds }),
    remove: (trackId) => ipcRenderer.invoke(MUSIC_IPC.QUEUE_REMOVE, trackId),
    clear: () => ipcRenderer.invoke(MUSIC_IPC.QUEUE_CLEAR),
    reorder: (trackIds) => ipcRenderer.invoke(MUSIC_IPC.QUEUE_REORDER, { trackIds })
  },
  getSettings: () => ipcRenderer.invoke(MUSIC_IPC.GET_SETTINGS),
  updateSettings: (updates) => ipcRenderer.invoke(MUSIC_IPC.UPDATE_SETTINGS, updates),
  getPlayback: () => ipcRenderer.invoke(MUSIC_IPC.GET_PLAYBACK),
  savePlayback: (snapshot) => ipcRenderer.invoke(MUSIC_IPC.SAVE_PLAYBACK, snapshot),
  checkTrack: (trackId) => ipcRenderer.invoke(MUSIC_IPC.CHECK_TRACK, trackId),
  ensurePlayable: (trackId, force) =>
    ipcRenderer.invoke(MUSIC_IPC.ENSURE_PLAYABLE, { trackId, force: force === true }),
  readPlayback: (trackId) => ipcRenderer.invoke(MUSIC_IPC.LIBRARY_READ_PLAYBACK, trackId),
  recentlyPlayed: () => ipcRenderer.invoke('music:recently-played'),
  addLink: (url) => ipcRenderer.invoke(MUSIC_IPC.ADD_LINK, url),
  openExternal: (url) => ipcRenderer.invoke(MUSIC_IPC.OPEN_EXTERNAL, url),
  youtube: {
    search: (query) => ipcRenderer.invoke(MUSIC_IPC.YOUTUBE_SEARCH, { query })
  },
  downloads: {
    engineStatus: () => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.ENGINE_STATUS),
    installEngine: () => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.ENGINE_INSTALL),
    analyze: (url) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.ANALYZE, url),
    start: (request) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.START, request),
    list: () => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.LIST),
    cancel: (jobId) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.CANCEL, jobId),
    retry: (jobId) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.RETRY, jobId),
    delete: (jobId) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.DELETE, jobId),
    clearHistory: () => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.CLEAR_HISTORY),
    getSettings: () => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.GET_SETTINGS),
    updateSettings: (updates) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.UPDATE_SETTINGS, updates),
    pickFolder: () => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.PICK_FOLDER),
    openFile: (jobId) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.OPEN_FILE, jobId),
    openFolder: (jobId) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.OPEN_FOLDER, jobId),
    openDir: () => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.OPEN_DIR),
    copyPath: (jobId) => ipcRenderer.invoke(MUSIC_DOWNLOAD_IPC.COPY_PATH, jobId),
    onEvent: (callback) => {
      const listener = (_event: IpcRendererEvent, payload: DownloadEvent): void => {
        callback(payload)
      }
      ipcRenderer.on(MUSIC_DOWNLOAD_IPC.EVENT, listener)
      return () => {
        ipcRenderer.removeListener(MUSIC_DOWNLOAD_IPC.EVENT, listener)
      }
    }
  }
}

const automationApi: AutomationApi = {
  list: () => ipcRenderer.invoke(AUTOMATION_IPC.LIST),
  get: (id) => ipcRenderer.invoke(AUTOMATION_IPC.GET, id),
  create: (draft) => ipcRenderer.invoke(AUTOMATION_IPC.CREATE, draft),
  update: (id, patch) => ipcRenderer.invoke(AUTOMATION_IPC.UPDATE, { id, patch }),
  remove: (id) => ipcRenderer.invoke(AUTOMATION_IPC.REMOVE, id),
  setEnabled: (id, enabled) => ipcRenderer.invoke(AUTOMATION_IPC.SET_ENABLED, { id, enabled }),
  runNow: (id) => ipcRenderer.invoke(AUTOMATION_IPC.RUN_NOW, id),
  cancelRun: (runId) => ipcRenderer.invoke(AUTOMATION_IPC.CANCEL_RUN, runId),
  listRuns: (automationId) => ipcRenderer.invoke(AUTOMATION_IPC.LIST_RUNS, automationId),
  getSettings: () => ipcRenderer.invoke(AUTOMATION_IPC.GET_SETTINGS),
  updateSettings: (patch) => ipcRenderer.invoke(AUTOMATION_IPC.UPDATE_SETTINGS, patch),
  getStatus: () => ipcRenderer.invoke(AUTOMATION_IPC.GET_STATUS),
  onEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: AutomationEvent): void => {
      callback(payload)
    }
    ipcRenderer.on(AUTOMATION_IPC.EVENT, listener)
    return () => {
      ipcRenderer.removeListener(AUTOMATION_IPC.EVENT, listener)
    }
  }
}

const secretaryApi: SecretaryApi = {
  getSettings: () => ipcRenderer.invoke(SECRETARY_IPC.GET_SETTINGS),
  saveKey: (key) => ipcRenderer.invoke(SECRETARY_IPC.SAVE_KEY, key),
  clearKey: () => ipcRenderer.invoke(SECRETARY_IPC.CLEAR_KEY),
  resetUsage: () => ipcRenderer.invoke(SECRETARY_IPC.RESET_USAGE),
  updateSettings: (settings) => ipcRenderer.invoke(SECRETARY_IPC.UPDATE_SETTINGS, settings),
  testConnection: (request) => ipcRenderer.invoke(SECRETARY_IPC.TEST_CONNECTION, request),
  createPlan: (request) => ipcRenderer.invoke(SECRETARY_IPC.CREATE_PLAN, request),
  chat: (request) => ipcRenderer.invoke(SECRETARY_IPC.CHAT, request),
  getDailyLearn: () => ipcRenderer.invoke(SECRETARY_IPC.GET_DAILY_LEARN),
  listThreads: (projectId) => ipcRenderer.invoke(SECRETARY_IPC.LIST_THREADS, projectId),
  listSessions: (projectId) => ipcRenderer.invoke(SECRETARY_IPC.LIST_SESSIONS, projectId),
  createThread: (request) => ipcRenderer.invoke(SECRETARY_IPC.CREATE_THREAD, request),
  renameThread: (request) => ipcRenderer.invoke(SECRETARY_IPC.RENAME_THREAD, request),
  deleteThread: (request) => ipcRenderer.invoke(SECRETARY_IPC.DELETE_THREAD, request),
  getThread: (threadId, before) => ipcRenderer.invoke(SECRETARY_IPC.GET_THREAD, threadId, before),
  listRuns: (projectId) => ipcRenderer.invoke(SECRETARY_IPC.LIST_RUNS, projectId),
  getRun: (runId) => ipcRenderer.invoke(SECRETARY_IPC.GET_RUN, runId),
  approvePlan: (runId) => ipcRenderer.invoke(SECRETARY_IPC.APPROVE_PLAN, runId),
  rejectPlan: (runId) => ipcRenderer.invoke(SECRETARY_IPC.REJECT_PLAN, runId),
  revisePlan: (request) => ipcRenderer.invoke(SECRETARY_IPC.REVISE_PLAN, request),
  answerRun: (request) => ipcRenderer.invoke(SECRETARY_IPC.ANSWER_RUN, request),
  cancelRun: (request) => ipcRenderer.invoke(SECRETARY_IPC.CANCEL_RUN, request),
  prepareRun: (request) => ipcRenderer.invoke(SECRETARY_IPC.PREPARE_RUN, request),
  failApprovedRun: (runId, reason) => ipcRenderer.invoke(SECRETARY_IPC.FAIL_APPROVED_RUN, runId, reason),
  dispatchRun: (request) => ipcRenderer.invoke(SECRETARY_IPC.DISPATCH_RUN, request),
  onEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: SecretaryEvent): void => callback(payload)
    ipcRenderer.on(SECRETARY_IPC.EVENT, listener)
    return () => ipcRenderer.removeListener(SECRETARY_IPC.EVENT, listener)
  }
}

const notificationsApi: NotificationsApi = {
  showCliTask: (payload) => ipcRenderer.invoke(NOTIFICATION_IPC.SHOW_CLI_TASK, payload),
  onClicked: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: CliTaskNotification): void => {
      callback(payload)
    }
    ipcRenderer.on(NOTIFICATION_IPC.CLICKED, listener)
    return () => {
      ipcRenderer.removeListener(NOTIFICATION_IPC.CLICKED, listener)
    }
  }
}

const resourcesApi: ResourcesApi = {
  getProfile: () => ipcRenderer.invoke(RESOURCES_IPC.GET_PROFILE),
  setProfile: (profile) => ipcRenderer.invoke(RESOURCES_IPC.SET_PROFILE, profile),
  snapshot: () => ipcRenderer.invoke(RESOURCES_IPC.SNAPSHOT),
  diskSnapshot: () => ipcRenderer.invoke(RESOURCES_IPC.DISK_SNAPSHOT),
  clearBrowserCache: () => ipcRenderer.invoke(RESOURCES_IPC.CLEAR_BROWSER_CACHE),
  cacheAnalysis: () => ipcRenderer.invoke(RESOURCES_IPC.CACHE_ANALYSIS),
  setCacheWarn: (megabytes) => ipcRenderer.invoke(RESOURCES_IPC.SET_CACHE_WARN, megabytes),
  respondCache: (accept) => ipcRenderer.invoke(RESOURCES_IPC.RESPOND_CACHE, accept)
}

const agentsApi: AgentsApi = {
  list: (folderPaths) => ipcRenderer.invoke(AGENTS_IPC.LIST, folderPaths)
}

const dashboardApi: DashboardApi = {
  system: () => ipcRenderer.invoke(DASHBOARD_IPC.SYSTEM),
  cleanupAdvice: (mode) => ipcRenderer.invoke(DASHBOARD_IPC.CLEANUP_ADVICE, mode),
  claudeActivity: () => ipcRenderer.invoke(DASHBOARD_IPC.CLAUDE_ACTIVITY),
  pulse: () => ipcRenderer.invoke(DASHBOARD_IPC.PULSE),
  gitActivity: (force) => ipcRenderer.invoke(DASHBOARD_IPC.GIT_ACTIVITY, force === true),
  briefing: (kind, mode) => ipcRenderer.invoke(DASHBOARD_IPC.BRIEFING, kind, mode),
  chat: {
    history: () => ipcRenderer.invoke(DASHBOARD_IPC.CHAT_HISTORY),
    send: (input) => ipcRenderer.invoke(DASHBOARD_IPC.CHAT_SEND, input),
    image: (id) => ipcRenderer.invoke(DASHBOARD_IPC.CHAT_IMAGE, id),
    stop: () => ipcRenderer.invoke(DASHBOARD_IPC.CHAT_STOP),
    reset: () => ipcRenderer.invoke(DASHBOARD_IPC.CHAT_RESET),
    onEvent: (callback) => {
      const listener = (_event: IpcRendererEvent, payload: HomeChatEvent): void => callback(payload)
      ipcRenderer.on(DASHBOARD_IPC.CHAT_EVENT, listener)
      return () => ipcRenderer.removeListener(DASHBOARD_IPC.CHAT_EVENT, listener)
    }
  }
}

const serverHealthApi: ServerHealthApi = {
  check: (serverId, target) => ipcRenderer.invoke(SERVER_HEALTH_IPC.CHECK, serverId, target)
}

const storageApi: StorageApi = {
  scan: () => ipcRenderer.invoke(STORAGE_IPC.SCAN),
  clean: (ids) => ipcRenderer.invoke(STORAGE_IPC.CLEAN, ids),
  reveal: (id) => ipcRenderer.invoke(STORAGE_IPC.REVEAL, id),
  analyze: () => ipcRenderer.invoke(STORAGE_IPC.ANALYZE)
}

const simulatorApi: SimulatorApi = {
  attach: () => ipcRenderer.invoke(SIMULATOR_IPC.ATTACH),
  detach: () => ipcRenderer.invoke(SIMULATOR_IPC.DETACH),
  close: () => ipcRenderer.invoke(SIMULATOR_IPC.CLOSE),
  view: (view) => ipcRenderer.invoke(SIMULATOR_IPC.VIEW, view),
  rotate: (rotation) => ipcRenderer.invoke(SIMULATOR_IPC.ROTATE, rotation),
  onAppInstalled: (callback) => {
    const listener = (_event: IpcRendererEvent, udid: unknown): void => {
      if (typeof udid === 'string') callback(udid)
    }
    ipcRenderer.on(SIMULATOR_IPC.APP_INSTALLED, listener)
    return () => {
      ipcRenderer.removeListener(SIMULATOR_IPC.APP_INSTALLED, listener)
    }
  },
  pointer: (event) => ipcRenderer.invoke(SIMULATOR_IPC.POINTER, event),
  key: (event) => ipcRenderer.invoke(SIMULATOR_IPC.KEY, event),
  button: (button) => ipcRenderer.invoke(SIMULATOR_IPC.BUTTON, button),
  openAccessibility: () => ipcRenderer.invoke(SIMULATOR_IPC.OPEN_ACCESSIBILITY),
  onEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: SimulatorClientEvent): void => {
      callback(payload)
    }
    ipcRenderer.on(SIMULATOR_IPC.EVENT, listener)
    return () => {
      ipcRenderer.removeListener(SIMULATOR_IPC.EVENT, listener)
    }
  }
}

const api: AppApi = {
  platform: process.platform,
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  pty: ptyApi,
  cli: cliApi,
  fs: fsApi,
  git: gitApi,
  persistence: persistenceApi,
  usage: usageApi,
  logs: logsApi,
  authProfiles: authProfilesApi,
  apiKeys: apiKeysApi,
  window: windowApi,
  developerIntelligence: developerIntelligenceApi,
  music: musicApi,
  automation: automationApi,
  secretary: secretaryApi,
  notifications: notificationsApi,
  resources: resourcesApi,
  storage: storageApi,
  serverHealth: serverHealthApi,
  dashboard: dashboardApi,
  agents: agentsApi,
  simulator: simulatorApi
}

contextBridge.exposeInMainWorld('api', api)

declare global {
  interface Window {
    api: AppApi
  }
}
