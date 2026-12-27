import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { cspPlugin } from './tools/csp.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), cspPlugin({ apiUrl: env.VITE_API_URL || 'http://localhost:3001/api' })],
    build: { manifest: true },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{js,jsx}', 'tools/**/*.test.js'],
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    }
  }
})
