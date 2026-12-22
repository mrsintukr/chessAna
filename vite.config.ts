import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site from https://<user>.github.io/chessAna/.
// Set BASE_PATH=/ when deploying to a custom domain, Netlify or Vercel.
const BUILD_BASE = process.env.BASE_PATH ?? '/chessAna/';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? BUILD_BASE : '/',
  plugins: [react()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    assetsInlineLimit: 32768,
  },
  test: {
    environment: 'node',
    globals: true,
  },
}));
