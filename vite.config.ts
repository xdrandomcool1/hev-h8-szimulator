import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: false, watch: { ignored: ['**/reference/**', '**/out/**', '**/docs/**', '**/tools/**'] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 4000, sourcemap: false },
  worker: { format: 'es' },
});
