import { app, BrowserWindow, session, shell } from 'electron'
import { disposeHomeChat } from './dashboard/home-chat'
import { join, resolve } from 'path'
import { fileURLToPath } from 'url'
import { ptyManager } from './cli/pty-manager'
import { loadUserShellEnv, scrubInheritedAgentSession } from './cli/shell-env'
import { registerIpcHandlers } from './ipc'
import { watchWindowChrome } from './ipc/window'
import { installConsoleCapture, recordRendererConsole } from './logs'
import { closePersistenceDatabase, initPersistenceDatabase } from './persistence/database'
import { guardWindowPersistenceClose } from './persistence/close-flush'
import { loadResourceProfile } from './resources/settings'
import { pruneOversizedBrowserCaches } from './resources/disk'
import { startAutoCare } from './storage/auto-care'
import { APP_DISPLAY_NAME, applyAppBranding, resolveAppIconPath } from './app-branding'
import { initDeveloperIntelligence } from './developer-intelligence/service'
import { registerMusicSchemes, registerMusicProtocol } from './music/protocol'
import { initMusic } from './music/service'
import { disposeDownloadManager, initDownloadManager } from './music/downloader/service'
import { disposeAutomationService, getAutomationSettings, initAutomationService } from './automation/service'
import { reconcilePersistedProjects } from './git/reconcile'
import {
  acquireSingleInstanceLock,
  isAppQuitting,
  markQuitting,
  registerMainWindow,
  watchPowerEvents
} from './lifecycle/background'
import { disposeTray, initTray } from './lifecycle/tray'
import { closeAllNotifications } from './notifications'
import { startSimulatorInstallWatch, stopSimulatorSession } from './simulator/session'

const isDev = !app.isPackaged
const isBackgroundStart = process.argv.includes('--background')
let quitRequested = false
let shutdownPrepared = false

function allowedExternalHttpUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl)
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) {
      return null
    }
    return url.toString()
  } catch {
    return null
  }
}

function isInternalAppUrl(rawUrl: string): boolean {
  try {
    const target = new URL(rawUrl)
    const rendererUrl = process.env['ELECTRON_RENDERER_URL']
    if (isDev && rendererUrl && target.origin === new URL(rendererUrl).origin) return true
    return target.protocol === 'file:' &&
      resolve(fileURLToPath(target)) === resolve(join(__dirname, '../renderer/index.html'))
  } catch {
    return false
  }
}

app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    const safeUrl = allowedExternalHttpUrl(url)
    if (safeUrl) {
      void shell.openExternal(safeUrl).catch((error) => {
        console.error('[security] could not open external link:', error)
      })
    }
    return { action: 'deny' }
  })

  if (contents.getType() === 'window') {
    contents.on('will-navigate', (event, url) => {
      if (!isInternalAppUrl(url)) event.preventDefault()
    })
  }
})

if (!acquireSingleInstanceLock()) {
  // Another instance owns the lock; exit immediately rather than continuing
  // to register schemes/handlers for a process that is about to die.
  app.exit(0)
}

registerMusicSchemes()

applyAppBranding()
installConsoleCapture()
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

function chromeUserAgent(): string {
  const chrome = process.versions.chrome || '120.0.0.0'
  return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome} Safari/537.36`
}

function createWindow(): BrowserWindow {
  const isWin = process.platform === 'win32'
  const isMac = process.platform === 'darwin'

  const iconPath = resolveAppIconPath()

  const mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: APP_DISPLAY_NAME,
    backgroundColor: '#0D0F12',
    ...(iconPath ? { icon: iconPath } : {}),
    frame: !isWin,
    titleBarStyle: isWin ? 'hidden' : isMac ? 'hiddenInset' : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
      autoplayPolicy: 'no-user-gesture-required'
    }
  })
  mainWindow.webContents.setUserAgent(chromeUserAgent())

  watchWindowChrome(mainWindow)
  registerMainWindow(mainWindow, createWindow)
  guardWindowPersistenceClose(
    mainWindow,
    () => {
      if (quitRequested) return true
      try {
        return !getAutomationSettings().backgroundMode
      } catch {
        return true
      }
    },
    () => quitRequested
  )

  // Chromium remembers page zoom per origin; Bikorch always opens at 100%.
  mainWindow.webContents.on('did-finish-load', () => mainWindow.webContents.setZoomFactor(1))

  mainWindow.on('ready-to-show', () => {
    // A `--background` launch (login start) initializes services and the
    // tray without flashing the workspace window (spec §5).
    if (!isBackgroundStart) mainWindow.show()
  })

  mainWindow.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      console.error(
        '[music] frame failed:',
        errorCode,
        errorDescription,
        validatedURL,
        isMainFrame ? 'main-frame' : 'iframe'
      )
    }
  )

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('Render process gone:', details)
  })

  mainWindow.webContents.on('console-message', (_event, level, message, _line, sourceId) => {
    recordRendererConsole(level, message, sourceId)
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

let stopSimulatorInstallWatch: () => void = () => undefined

app.whenReady().then(async () => {
  applyAppBranding()
  // Started from a Claude Code session? Its markers must not reach our CLI panels.
  scrubInheritedAgentSession()
  // Dock/Finder launches miss the user's shell PATH; load it before any PTY spawn.
  loadUserShellEnv()
  // PTY host is spawned on first terminal/CLI open (and reconnects if a durable
  // host is already alive). Do not pay for a host process at startup.
  try {
    await initPersistenceDatabase()
    loadResourceProfile()
    initDeveloperIntelligence()
    initMusic()
    await initDownloadManager()
    try {
      initAutomationService()
    } catch (error) {
      console.error('Automation service failed to start:', error)
    }
    void reconcilePersistedProjects().catch((error) => {
      console.error('Agent run reconcile failed:', error)
    })
  } catch (error) {
    console.error('Persistence init failed, continuing without database:', error)
  }
  registerMusicProtocol()
  registerIpcHandlers()
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media' || permission === 'fullscreen')
  })
  createWindow()
  stopSimulatorInstallWatch = startSimulatorInstallWatch()
  void pruneOversizedBrowserCaches().catch((error) => {
    console.error('Browser cache maintenance failed:', error)
  })
  startAutoCare()
  initTray()
  watchPowerEvents()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (isAppQuitting()) return
  let backgroundMode = false
  try {
    backgroundMode = getAutomationSettings().backgroundMode
  } catch {
    backgroundMode = false
  }
  // The tray keeps the process alive when background mode is enabled, even
  // on platforms that would otherwise quit once every window closes.
  if (backgroundMode) return
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  quitRequested = true
  markQuitting()
  if (shutdownPrepared) return
  shutdownPrepared = true
  disposeAutomationService()
  disposeTray()
  disposeDownloadManager()
  closeAllNotifications()
  disposeHomeChat()
  // Keep durable host sessions alive so updates/restarts can reattach.
  ptyManager.releaseForAppQuit()
  stopSimulatorInstallWatch()
  stopSimulatorSession()
})

app.on('will-quit', () => {
  closePersistenceDatabase()
})
