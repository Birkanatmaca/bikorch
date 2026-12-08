import { ipcMain } from 'electron'
import { AGENTS_IPC } from '@shared/contracts/agents'
import { listSubagents } from '../agents/subagents'
import { assertTrustedMainWindow } from './trusted-sender'

export function registerAgentsHandlers(): void {
  ipcMain.handle(AGENTS_IPC.LIST, (event, folderPaths: unknown) => {
    assertTrustedMainWindow(event)
    const folders = Array.isArray(folderPaths)
      ? folderPaths.filter((value): value is string => typeof value === 'string' && value.length > 0).slice(0, 6)
      : []
    if (folders.length === 0) return { agents: [], takenAt: Date.now() }
    return listSubagents(folders)
  })
}
