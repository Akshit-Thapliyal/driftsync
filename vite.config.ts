import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Small fonts built into the CSS would be blocked by the rules in public/_headers.
  build: { assetsInlineLimit: 0 },
  plugins: [
    react(),
    cloudflare(),
    // Stores the app itself on the device, so it opens with no network.
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'DriftSync',
        short_name: 'DriftSync',
        description: 'Building inspections that survive lost signal and changing forms.',
        theme_color: '#9fd8e6',
        background_color: '#fffaf0',
        display: 'standalone',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
});
