import iconMap from './file-icon-map.json'

/**
 * Real language, tool and folder icons (Material Icon Theme, MIT). The map is built by
 * scripts/gen-file-icons.mjs; only the SVGs it references are shipped.
 */
interface IconMap {
  ext: Record<string, string>
  file: Record<string, string>
  folder: Record<string, string>
  folderOpen: Record<string, string>
  defaultFile: string
  defaultFolder: string
  defaultFolderOpen: string
}

const map = iconMap as IconMap

const urlCache = new Map<string, string>()

export function iconUrl(name: string): string {
  let url = urlCache.get(name)
  if (!url) {
    url = new URL(`../assets/file-icons/${name}.svg`, import.meta.url).href
    urlCache.set(name, url)
  }
  return url
}

export function fileIconName(fileName: string): string {
  const lower = fileName.toLowerCase()
  const exact = map.file[lower]
  if (exact) return exact
  // "app.test.ts" tries "test.ts" and then "ts".
  const parts = lower.split('.')
  for (let index = 1; index < parts.length; index += 1) {
    const hit = map.ext[parts.slice(index).join('.')]
    if (hit) return hit
  }
  return map.defaultFile
}

export function folderIconName(folderName: string, open: boolean): string {
  const lower = folderName.toLowerCase()
  if (open) return map.folderOpen[lower] ?? map.defaultFolderOpen
  return map.folder[lower] ?? map.defaultFolder
}
