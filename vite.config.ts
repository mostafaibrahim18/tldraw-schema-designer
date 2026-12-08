import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  // PGlite finds its .wasm file next to its own code, so Vite shouldn't bundle it in dev.
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  test: { environment: 'jsdom', setupFiles: './tests/setup.ts' },
})
