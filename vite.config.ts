import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Relative base so the build works on Vercel, Netlify, GitHub Pages or any sub-folder.
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 1200,
    // record.html is the team's sign-recording studio (not linked from the film).
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), record: resolve(__dirname, 'record.html') } },
  },
});
