import { useRef } from 'react'
import { useWorkspaceStore } from '@renderer/stores/workspace-store'
import { useTerminalStore } from '@renderer/stores/terminal-store'
import { useActivityAttentionStore } from '@renderer/stores/activity-attention-store'
import { useOpenProject } from '@renderer/hooks/use-open-project'
import { summarizeProjectTabActivity, type ProjectTabActivity } from '@renderer/lib/project-activity'
import { focusWorkspacePanel } from '@renderer/lib/app-events'
import { cn, formatProjectName } from '@renderer/lib/utils'
import { FolderOpen, House, Plus, X } from 'lucide-react'
import type { Project } from '@shared/types'

function TabFace({
  project,
  isActive,
  activity
}: {
  project: Project
  isActive: boolean
  activity: ProjectTabActivity
}): React.JSX.Element {
  return (
    <>
      <span
        className={cn(
          'project-tab-dot',
          isActive && activity.signal === 'idle' && 'is-on',
          activity.signal === 'busy' && 'is-busy',
          activity.signal === 'ready' && 'is-ready',
          activity.signal === 'error' && 'is-error'
        )}
        aria-hidden
      />
      <span className="project-tab-name">{project.name}</span>
      {activity.signal !== 'idle' && (
        <span className={cn('project-tab-state', `is-${activity.signal}`)} role="status">
          {activity.signal === 'busy'
            ? activity.busyCount > 1 ? `${activity.busyCount} working` : 'Working'
            : activity.signal === 'ready' ? 'Done' : 'Alert'}
        </span>
      )}
    </>
  )
}

export function ProjectTabs(): React.JSX.Element {
  const projects = useWorkspaceStore((s) => s.projects)
  const activeProjectId = useWorkspaceStore((s) => s.activeProjectId)
  const homeVisible = useWorkspaceStore((s) => s.homeVisible)
  const showHome = useWorkspaceStore((s) => s.showHome)
  const workspaces = useWorkspaceStore((s) => s.workspaces)
  const setActiveProject = useWorkspaceStore((s) => s.setActiveProject)
  const removeProject = useWorkspaceStore((s) => s.removeProject)
  const updateProject = useWorkspaceStore((s) => s.updateProject)
  const sessions = useTerminalStore((s) => s.sessions)
  const attentionByProject = useActivityAttentionStore((s) => s.attentionByProject)
  const { openFolderPicker } = useOpenProject()
  const listRef = useRef<HTMLDivElement>(null)
  const draggedProjectIdRef = useRef<string | null>(null)
  const draggedTabRef = useRef<HTMLDivElement | null>(null)
  const dropTabRef = useRef<HTMLDivElement | null>(null)

  const activityFor = (projectId: string): ProjectTabActivity =>
    summarizeProjectTabActivity({
      panels: workspaces[projectId]?.panels ?? [],
      sessions,
      attention: attentionByProject[projectId] ?? []
    })

  const activateProject = (projectId: string): void => {
    const attentionStore = useActivityAttentionStore.getState()
    const pending = attentionStore.attentionByProject[projectId]
    const review = pending?.reduce((latest, item) => (item.at >= latest.at ? item : latest), pending[0])
    setActiveProject(projectId)
    attentionStore.clearProject(projectId)
    if (!review) return
    window.setTimeout(() => focusWorkspacePanel(review.panelId), 40)
  }

  const handleSelectFolder = async (projectId: string): Promise<void> => {
    const folder = await window.api.selectFolder()
    if (folder) {
      updateProject(projectId, {
        folderPath: folder,
        name: formatProjectName(folder, 'Untitled')
      })
    }
  }

  const handleActivate = (event: React.PointerEvent<HTMLDivElement>, projectId: string): void => {
    if (event.button !== 0) return
    if ((event.target as HTMLElement).closest('[data-tab-action]')) return
    event.stopPropagation()
    activateProject(projectId)
  }

  const finishDragging = (): void => {
    draggedTabRef.current?.classList.remove('is-dragging')
    dropTabRef.current?.classList.remove('is-drop-target')
    draggedProjectIdRef.current = null
    draggedTabRef.current = null
    dropTabRef.current = null
  }

  const setDropTarget = (tab: HTMLDivElement): void => {
    if (dropTabRef.current === tab) return
    dropTabRef.current?.classList.remove('is-drop-target')
    dropTabRef.current = tab
    tab.classList.add('is-drop-target')
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>, targetProjectId: string): void => {
    event.preventDefault()
    const sourceProjectId = event.dataTransfer.getData('application/x-bikorch-project') || draggedProjectIdRef.current
    if (!sourceProjectId || sourceProjectId === targetProjectId) {
      finishDragging()
      return
    }
    const fromIndex = projects.findIndex((project) => project.id === sourceProjectId)
    const toIndex = projects.findIndex((project) => project.id === targetProjectId)
    if (fromIndex >= 0 && toIndex >= 0) {
      useWorkspaceStore.getState().reorderProjects(fromIndex, toIndex)
    }
    finishDragging()
  }

  return (
    <div
      ref={listRef}
      className="project-tabs relative flex h-full min-w-0 w-full items-center overflow-x-auto"
      role="tablist"
      aria-label="Open projects"
    >
      <button
        type="button"
        role="tab"
        aria-selected={homeVisible}
        className={cn('project-home-tab app-no-drag', homeVisible && 'is-active')}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.stopPropagation()
          showHome()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') showHome()
        }}
        title="Home"
        aria-label="Home"
      >
        <House className="h-4 w-4" aria-hidden />
      </button>
      {projects.map((project) => {
        const isActive = !homeVisible && project.id === activeProjectId
        const activity = activityFor(project.id)
        const tabTitle = [project.folderPath || project.name, activity.label].filter(Boolean).join(' · ')

        return (
          <div
            key={project.id}
            data-project-id={project.id}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('application/x-bikorch-project', project.id)
              draggedProjectIdRef.current = project.id
              draggedTabRef.current = event.currentTarget
              event.currentTarget.classList.add('is-dragging')
            }}
            onDragOver={(event) => {
              if (draggedProjectIdRef.current === project.id) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setDropTarget(event.currentTarget)
            }}
            onDragLeave={(event) => {
              const nextTarget = event.relatedTarget
              if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return
              if (dropTabRef.current?.dataset.projectId !== project.id) return
              dropTabRef.current.classList.remove('is-drop-target')
              dropTabRef.current = null
            }}
            onDrop={(event) => handleDrop(event, project.id)}
            onDragEnd={finishDragging}
            onPointerDown={(event) => handleActivate(event, project.id)}
            role="tab"
            aria-selected={isActive}
            aria-label={activity.label ? `${project.name}. ${activity.label}` : project.name}
            title={tabTitle}
            tabIndex={isActive ? 0 : -1}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                activateProject(project.id)
              }
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                event.preventDefault()
                const index = projects.findIndex((item) => item.id === project.id)
                const next =
                  event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? projects.length - 1
                      : (index + (event.key === 'ArrowRight' ? 1 : -1) + projects.length) %
                        projects.length
                activateProject(projects[next].id)
                const tabs = listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')
                tabs?.[next]?.focus()
              }
            }}
            className={cn(
              'project-tab group relative flex max-w-[196px] items-center gap-1.5 app-no-drag',
              isActive ? 'is-active' : 'is-idle',
              activity.signal === 'busy' && 'is-working',
              activity.signal === 'ready' && 'is-ready',
              activity.signal === 'error' && 'is-alert'
            )}
          >
            <TabFace project={project} isActive={isActive} activity={activity} />
            <button
              type="button"
              data-tab-action="folder"
              onClick={() => void handleSelectFolder(project.id)}
              className="project-tab-action"
              title="Select project folder"
              aria-label={`Select folder for ${project.name}`}
            >
              <FolderOpen className="h-3 w-3" />
            </button>
            <button
              type="button"
              data-tab-action="close"
              onClick={() => removeProject(project.id)}
              className="project-tab-close"
              title="Close project"
              aria-label={`Close project ${project.name}`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )
      })}

      <button
        type="button"
        onClick={() => void openFolderPicker({ forceNew: true })}
        className="project-tab-new app-no-drag"
        title="New project"
        aria-label="New project"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
