import { defineConfig } from 'vite';

// Relative base so the build works on Vercel, Netlify, GitHub Pages or any sub-folder.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1200 },
});
