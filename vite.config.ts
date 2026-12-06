import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Served from https://<user>.github.io/hidden-track/ — must match the GitHub repository name.
// HashRouter keeps client-side routes working without a 404.html fallback.
export default defineConfig({
  base: '/hidden-track/',
  plugins: [react(), tailwindcss()],
});
