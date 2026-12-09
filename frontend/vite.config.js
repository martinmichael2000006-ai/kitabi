import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { kitabiLegacy } from './build/legacyPlugin.js';
import { kitabiLegacyStatic } from './build/legacyStatic.js';

export default defineConfig({
  plugins: [vue(), kitabiLegacy(), kitabiLegacyStatic()],
  server: { port: 5173, fs: { allow: ['..'] } },
  build: { target: 'es2020', sourcemap: true }
});
