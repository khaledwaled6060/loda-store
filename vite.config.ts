import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const worker = 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist/client',
    assetsDir: 'static',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: worker, changeOrigin: true },
      '/d': { target: worker, changeOrigin: true },
      '/media': { target: worker, changeOrigin: true },
      '/feeds': { target: worker, changeOrigin: true },
    },
  },
});
