import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { kitabiLegacy } from './build/legacyPlugin.js';

export default defineConfig({
  plugins: [vue(), kitabiLegacy()],
  server: { port: 5173, fs: { allow: ['..'] } },
  build: { target: 'es2020', sourcemap: true }
});
