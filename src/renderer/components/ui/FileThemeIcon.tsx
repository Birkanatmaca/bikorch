import { fileIconName, folderIconName, iconUrl } from '@renderer/lib/file-icon-theme'
import { cn } from '@renderer/lib/utils'

export function FileThemeIcon({ name, className }: { name: string; className?: string }): React.JSX.Element {
  return <img src={iconUrl(fileIconName(name))} alt="" draggable={false} className={cn('file-theme-icon', className)} />
}

export function FolderThemeIcon({ name, open, className }: { name: string; open: boolean; className?: string }): React.JSX.Element {
  return <img src={iconUrl(folderIconName(name, open))} alt="" draggable={false} className={cn('file-theme-icon', className)} />
}
