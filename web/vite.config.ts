import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// API_TARGET points the dev and preview proxies at another API instance (for example a fixture server on 8791)
const api = process.env.API_TARGET || 'http://localhost:8790'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5190, proxy: { '/api': { target: api, changeOrigin: true } } },
  preview: { port: 5191, proxy: { '/api': { target: api, changeOrigin: true } } },
})
