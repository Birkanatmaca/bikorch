import { create } from 'zustand'
import type { ProcessFinishOutcome } from '@renderer/lib/project-activity'
import { noteCliFinished } from '@renderer/lib/notification-feed'
import { useWorkspaceStore } from '@renderer/stores/workspace-store'

/** How long a finished tab stays marked while you are already looking at that project. */
const SEEN_CLEAR_MS = 4000

export interface ProcessNotice {
  id: string
  projectId: string
  panelId: string
  projectName: string
  title: string
  outcome: ProcessFinishOutcome
  at: number
}

interface ActivityAttentionStore {
  attentionByProject: Record<string, ProcessNotice[]>
  noteFinish: (input: {
    projectId: string
    panelId: string
    projectName: string
    title: string
    outcome: ProcessFinishOutcome
  }, options?: { notify?: boolean }) => void
  clearProject: (projectId: string) => void
  /** Drops notices for panels that no longer exist. */
  prune: (livePanelIds: Set<string>) => void
}

export const useActivityAttentionStore = create<ActivityAttentionStore>((set) => ({
  attentionByProject: {},

  noteFinish: (input, options = {}) => {
    const at = Date.now()
    const notice: ProcessNotice = {
      id: `${input.panelId}:${at}`,
      projectId: input.projectId,
      panelId: input.panelId,
      projectName: input.projectName,
      title: input.title,
      outcome: input.outcome,
      at
    }
    set((state) => {
      const existing = state.attentionByProject[input.projectId] ?? []
      return {
        attentionByProject: {
          ...state.attentionByProject,
          [input.projectId]: [...existing.filter((item) => item.panelId !== input.panelId), notice]
        }
      }
    })
    // You are watching this project right now: the mark is an echo, not an unseen result.
    const workspace = useWorkspaceStore.getState()
    if (workspace.activeProjectId === input.projectId && !workspace.homeVisible && document.hasFocus()) {
      window.setTimeout(() => {
        set((state) => {
          const list = state.attentionByProject[input.projectId]
          if (!list?.some((item) => item.id === notice.id)) return state
          const rest = list.filter((item) => item.id !== notice.id)
          const { [input.projectId]: _drop, ...others } = state.attentionByProject
          return { attentionByProject: rest.length > 0 ? { ...others, [input.projectId]: rest } : others }
        })
      }, SEEN_CLEAR_MS)
    }
    if (options.notify !== false) {
      noteCliFinished({
        projectId: notice.projectId,
        projectName: notice.projectName,
        panelId: notice.panelId,
        title: notice.title,
        outcome: notice.outcome
      })
    }
  },

  prune: (livePanelIds) => {
    set((state) => {
      let changed = false
      const next: Record<string, ProcessNotice[]> = {}
      for (const [projectId, notices] of Object.entries(state.attentionByProject)) {
        // Manager runs use synthetic panel ids; they are cleared by visiting the project.
        const kept = notices.filter((notice) => notice.panelId.startsWith('secretary:') || livePanelIds.has(notice.panelId))
        if (kept.length !== notices.length) changed = true
        if (kept.length > 0) next[projectId] = kept
      }
      return changed ? { attentionByProject: next } : state
    })
  },

  clearProject: (projectId) => {
    set((state) => {
      if (!state.attentionByProject[projectId]) return state
      const { [projectId]: _removed, ...attentionByProject } = state.attentionByProject
      return { attentionByProject }
    })
  }
}))
