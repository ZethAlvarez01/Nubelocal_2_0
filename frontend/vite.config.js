import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  optimizeDeps: { include: ['@zip.js/zip.js/lib/zip-core-native.js'] },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        configure: (proxy) =>
          proxy.on('proxyReq', (req) => req.setHeader('origin', 'http://127.0.0.1:8787')),
      },
    },
  },
})
