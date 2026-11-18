import type { ITheme, ITerminalOptions } from '@xterm/xterm'
import type { PtyKind } from '@shared/contracts/pty'
import { currentResourceLimits } from '@renderer/lib/resource-limits'

export const TERMINAL_THEME: ITheme = {
  background: '#050404',
  foreground: '#E8EDF4',
  cursor: '#ff2d46',
  cursorAccent: '#050404',
  selectionBackground: '#ff2d4655',
  selectionForeground: '#FFFFFF',
  selectionInactiveBackground: '#ff2d4630',
  black: '#1B1F27',
  red: '#FF6B7A',
  green: '#3ddc84',
  yellow: '#F5C14A',
  blue: '#6CB6FF',
  magenta: '#ff4d9d',
  cyan: '#22d3ee',
  white: '#E8EDF4',
  brightBlack: '#7B8494',
  brightRed: '#FF8A94',
  brightGreen: '#86efac',
  brightYellow: '#FDE68A',
  brightBlue: '#93C5FD',
  brightMagenta: '#ff85bd',
  brightCyan: '#67e8f9',
  brightWhite: '#FFFFFF'
}

const BASE_TERMINAL_OPTIONS: ITerminalOptions = {
  cursorBlink: true,
  cursorStyle: 'bar',
  cursorWidth: 1,
  disableStdin: false,
  fontFamily: "'Cascadia Mono', 'Cascadia Code', 'JetBrains Mono', 'SFMono-Regular', Menlo, Monaco, Consolas, monospace",
  fontWeight: '400',
  fontWeightBold: '700',
  letterSpacing: 0,
  theme: TERMINAL_THEME,
  allowProposedApi: true,
  drawBoldTextInBrightColors: true,
  smoothScrollDuration: 0,
  overviewRulerWidth: 0,
  rescaleOverlappingGlyphs: true,
  customGlyphs: true,
  minimumContrastRatio: 1
}

export const TERMINAL_OPTIONS: ITerminalOptions = {
  ...BASE_TERMINAL_OPTIONS,
  fontSize: 13,
  lineHeight: 1.15
}

export function getTerminalOptions(kind: PtyKind): ITerminalOptions {
  const limits = currentResourceLimits()
  const scrollback =
    kind === 'cursor' ||
    kind === 'claude' ||
    kind === 'gemini' ||
    kind === 'antigravity' ||
    kind === 'codex'
      ? limits.cliTerminalScrollback
      : limits.terminalScrollback

  if (
    kind === 'cursor' ||
    kind === 'claude' ||
    kind === 'gemini' ||
    kind === 'antigravity' ||
    kind === 'codex'
  ) {
    return {
      ...BASE_TERMINAL_OPTIONS,
      fontSize: 12,
      lineHeight: 1,
      scrollback
    }
  }

  return {
    ...TERMINAL_OPTIONS,
    scrollback
  }
}
