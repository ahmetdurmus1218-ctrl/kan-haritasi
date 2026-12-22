import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { anatomyPacksPlugin } from './vite-plugins/anatomyPacks.ts';
import { securityPlugin, serviceWorkerPlugin } from './vite-plugins/security.ts';

/** Sürüm numarası APK ile aynı dosyadan (apps/android/version.properties). */
const build = /^build=(\d+)/m.exec(readFileSync(new URL('../android/version.properties', import.meta.url), 'utf8'))?.[1];

export default defineConfig({
  // Göreli yollar: GitHub Pages alt dizini ve Android WebViewAssetLoader için.
  base: './',
  plugins: [react(), tailwindcss(), securityPlugin(), serviceWorkerPlugin(), anatomyPacksPlugin()],
  define: {
    // Hakkında ekranında gösterilen sürüm.
    __KH_BUILD__: JSON.stringify(build ? `1.0.${build}` : 'yerel'),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: 'es' },
});
