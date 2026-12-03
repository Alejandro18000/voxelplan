import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'privacy.html', 'llms.txt', 'robots.txt', 'sitemap.xml'],
      manifest: {
        name: 'CraftLayer — Planos 3D Capa por Capa para Minecraft',
        short_name: 'CraftLayer',
        description:
          'Convierte imágenes 2D y modelos 3D en planos interactivos capa por capa para Minecraft Survival (Java y Bedrock 1.12.2–26.4).',
        theme_color: '#eef2f7',
        background_color: '#eef2f7',
        display: 'standalone',
        orientation: 'any',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
      }
    })
  ],
  worker: {
    format: 'es'
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          vendor: ['react', 'react-dom', 'lucide-react', 'fflate']
        }
      }
    }
  }
});
