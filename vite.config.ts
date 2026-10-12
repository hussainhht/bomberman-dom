import { defineConfig } from 'vite';
import { config } from './src/server/config.js';

// Browser connections use the page origin; Vite forwards /ws to the Node server.
const proxy = {
  '/ws': { target: `ws://127.0.0.1:${config.port}`, ws: true },
};

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    proxy,
  },
});
