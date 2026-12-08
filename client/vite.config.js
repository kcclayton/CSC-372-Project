import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React dev server forwards /api to the Express server,
// so the browser sees one origin and session cookies just work.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
