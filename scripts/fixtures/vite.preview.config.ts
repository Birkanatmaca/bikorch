import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
const root = resolve(__dirname, '../..')
export default defineConfig({
  root,
  server: { port: 5199, fs: { strict: false } },
  resolve: { alias: { '@renderer': resolve(root, 'src/renderer'), '@shared': resolve(root, 'src/shared') } },
  plugins: [react(), tailwindcss()]
})
