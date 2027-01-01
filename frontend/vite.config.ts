import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['logo-icon.svg', 'logo.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'],
      minify: false,
      workbox: {
        mode: 'development',
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            // Never cache authenticated API responses across users
            urlPattern: /\/api\//,
            handler: 'NetworkOnly',
          },
        ],
      },
      manifest: {
        name: 'Hourly',
        short_name: 'Hourly',
        description: 'Time tracking and paycheck calculator by Okami Designs',
        theme_color: '#141210',
        background_color: '#141210',
        display: 'standalone',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
    })
  ],
  server: {
    host: '0.0.0.0', // Listen on all interfaces for mobile access
    port: 5173,
    proxy: {
      '/api': {
        // macOS AirPlay Receiver can hold port 5000; override with API_PROXY_TARGET
        target: process.env.API_PROXY_TARGET || 'http://localhost:5000',
        changeOrigin: true
      }
    }
  },
  preview: {
    host: '0.0.0.0', // Allow mobile access to preview server
    port: 5173
  }
})


