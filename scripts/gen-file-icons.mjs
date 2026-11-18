// Builds the file/folder icon map from material-icon-theme and copies only the SVGs it uses.
// Run: node scripts/gen-file-icons.mjs
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = dirname(require.resolve('material-icon-theme/package.json'))
const { generateManifest } = require('material-icon-theme')
const manifest = generateManifest()

const used = new Set()
const nameOf = (id) => {
  const def = manifest.iconDefinitions[id]
  if (!def) return null
  const name = def.iconPath.split('/').pop().replace(/\.svg$/, '')
  used.add(name)
  return name
}
const pick = (table) => Object.fromEntries(Object.entries(table).map(([key, id]) => [key.toLowerCase(), nameOf(id)]).filter(([, v]) => v))

const map = {
  ext: pick(manifest.fileExtensions),
  file: pick(manifest.fileNames),
  folder: pick(manifest.folderNames),
  folderOpen: pick(manifest.folderNamesExpanded),
  defaultFile: nameOf(manifest.file),
  defaultFolder: nameOf(manifest.folder),
  defaultFolderOpen: nameOf(manifest.folderExpanded)
}

const out = join(root, 'src/renderer/assets/file-icons')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const name of used) copyFileSync(join(pkg, 'icons', `${name}.svg`), join(out, `${name}.svg`))
writeFileSync(join(root, 'src/renderer/lib/file-icon-map.json'), JSON.stringify(map))
console.log(`${used.size} icons, ${Object.keys(map.ext).length} extensions`)
