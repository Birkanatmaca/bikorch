import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const sharedAlias = {
  '@shared': resolve('src/shared')
}

export default defineConfig({
  main: {
    resolve: { alias: sharedAlias },
    plugins: [
      // Pure JS deps (cron-parser is ESM-only) must be bundled. Native modules and
      // sql.js (WASM file) stay external and are copied into the packaged app.
      externalizeDepsPlugin({ exclude: ['cron-parser', '@xterm/headless'] })
    ],
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/main/index.ts'),
          'pty-host': resolve('src/main/cli/pty-host/main.ts')
        }
      }
    }
  },
  preload: {
    resolve: { alias: sharedAlias },
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer'),
        '@shared': resolve('src/shared')
      }
    },
    // Monaco is only imported from the lazy IDE overlay. Discovering it on the
    // first file open re-optimizes deps and the overlay fetch fails with 504.
    optimizeDeps: {
      include: ['@monaco-editor/react', 'monaco-editor']
    },
    // The ~1100 file-type icons are looked up by name, so each stays its own file and loads when
    // a tree row shows it, instead of all of them riding inside the main script.
    build: {
      assetsInlineLimit: (file) => (/file-icons\/.+\.svg$/.test(file) ? false : undefined)
    },
    plugins: [react(), tailwindcss()],
    worker: {
      format: 'es'
    }
  }
})
