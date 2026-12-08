import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Traccar listens on ports 5001-8082 on this PC, including Vite's default
  // 5173, so the dashboard uses 4173. strictPort fails loudly instead of
  // silently moving to a port the backend's CORS setting doesn't allow.
  server: {
    port: 4173,
    strictPort: true,
  },
})
