import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/management-app/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-source.png'],
      manifest: {
        id: '/management-app/',
        name: '拾序',
        short_name: '拾序',
        description: '拾起日常，整理大学生活。',
        theme_color: '#536B59',
        background_color: '#E9EEE7',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/management-app/',
        icons: [
          {
            src: '/management-app/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/management-app/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ]
});