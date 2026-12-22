import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the site from https://<user>.github.io/chessAna/.
// Set BASE_PATH=/ when deploying to a custom domain, Netlify or Vercel.
const BUILD_BASE = process.env.BASE_PATH ?? '/chessAna/';

// `vite preview` must use the same base as the build it serves; only the dev server uses '/'.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? BUILD_BASE : '/',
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
