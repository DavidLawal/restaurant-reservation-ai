import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Send every /api request to the Express backend.
    // The browser thinks it's talking to one server, so the login cookie just works.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
