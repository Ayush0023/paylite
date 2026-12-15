import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// `vite` / `vite build`        -> talks to the Spring Boot backend at /api (proxied to :8080 in dev).
// `vite --mode demo` / build:demo -> answers every /api call from an in-browser fake server (src/demo).
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: true },
    },
  },
  build: {
    sourcemap: false,
    // The demo build ships as one JS file next to index.html, so it works from any static host or sandboxed page.
    modulePreload: mode === 'demo' ? false : { polyfill: true },
    rollupOptions: mode === 'demo' ? { output: { inlineDynamicImports: true } } : {},
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test-setup.js',
    // Tests run against the in-browser demo API, so no backend is needed.
    env: { VITE_DEMO: '1' },
    testTimeout: 20000,
  },
}))
