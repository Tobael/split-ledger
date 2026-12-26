import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@fair-money/core': path.resolve(__dirname, '../core/src/index.ts'),
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        app: path.resolve(__dirname, 'index.html'),
        reload: path.resolve(__dirname, 'reload.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/@noble/post-quantum/')) return 'post-quantum';
          if (id.includes('/node_modules/cborg/')) return 'invite-codec';
          if (id.includes('/node_modules/zod/')) return 'validation';
        },
      },
    },
  },
  server: {
    proxy: {
      // Proxy WebSocket connections to the relay server
      '/ws/v3': {
        target: 'ws://localhost:8443',
        ws: true,
        changeOrigin: true,
      },
      // Proxy REST API calls to the relay server
      '/api': {
        target: 'http://localhost:8443',
        changeOrigin: true,
      },
    },
  },
})
