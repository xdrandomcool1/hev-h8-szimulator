import fs from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version) },
  server: { port: 5173, strictPort: false, watch: { ignored: ['**/reference/**', '**/out/**', '**/docs/**', '**/tools/**'] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 4000, sourcemap: false },
  worker: { format: 'es' },
});
