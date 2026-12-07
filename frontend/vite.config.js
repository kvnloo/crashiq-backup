import http from 'node:http'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev: the app on :3000 calls /api/*, proxied to FastAPI on :8000 with /api stripped.
// Prod: FastAPI serves this build and strips /api itself, so the same URLs work.
export default defineConfig({
  plugins: [react()],
  // @aitt/map ships its source and loads MapLibre's worker as a file (?url): the dev server must not pre-bundle it.
  optimizeDeps: { exclude: ['@aitt/map'] },
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        // Keep the connection to the API open. Asked with "Connection: close" (the proxy's default), the Python server on
        // Windows cuts answers over about 1.3 MB short, and the Crash profile never finishes loading.
        agent: new http.Agent({ keepAlive: true }),
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.js'],
    css: false,
  },
})
