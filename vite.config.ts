import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local/VPS builds use `/`. The GitHub Pages workflow sets
// VITE_BASE_PATH=/<repository-name>/ because project sites live in a subpath.
const base = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base: base.endsWith('/') ? base : `${base}/`,
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/uploads': 'http://127.0.0.1:8787',
    },
  },
});
