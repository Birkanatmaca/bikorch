import { BrowserWindow, ipcMain, dialog } from 'electron'
import { registerPtyHandlers } from './pty'
import { registerCliHandlers } from './cli'
import { registerFilesystemHandlers } from './filesystem'
import { registerGitHandlers } from './git'
import { registerPersistenceHandlers } from './persistence'
import { registerWindowHandlers } from './window'
import { registerUsageHandlers } from './usage'
import { registerAuthProfileHandlers } from './auth-profiles'
import { registerLogsHandlers } from './logs'
import { registerDeveloperIntelligenceHandlers } from './developer-intelligence'
import { registerMusicHandlers } from './music'
import { registerAutomationHandlers } from './automation'
import { registerNotificationHandlers } from './notifications'
import { registerResourceHandlers } from './resources'
import { registerStorageHandlers } from './storage'
import { registerServerHandlers } from './servers'
import { registerDashboardHandlers } from './dashboard'
import { registerAgentsHandlers } from './agents'
import { registerSecretaryHandlers } from './secretary'
import { registerApiKeyHandlers } from './api-keys'
import { registerSimulatorHandlers } from './simulator'

export function registerIpcHandlers(): void {
  registerPtyHandlers()
  registerCliHandlers()
  registerFilesystemHandlers()
  registerGitHandlers()
  registerPersistenceHandlers()
  registerWindowHandlers()
  registerUsageHandlers()
  registerAuthProfileHandlers()
  registerLogsHandlers()
  registerDeveloperIntelligenceHandlers()
  registerMusicHandlers()
  registerAutomationHandlers()
  registerNotificationHandlers()
  registerResourceHandlers()
  registerStorageHandlers()
  registerServerHandlers()
  registerDashboardHandlers()
  registerAgentsHandlers()
  registerSecretaryHandlers()
  registerApiKeyHandlers()
  registerSimulatorHandlers()

  ipcMain.handle('dialog:selectFolder', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = win
      ? await dialog.showOpenDialog(win, {
          title: 'Select project folder',
          properties: ['openDirectory']
        })
      : await dialog.showOpenDialog({
          title: 'Select project folder',
          properties: ['openDirectory']
        })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    return result.filePaths[0]
  })
}
