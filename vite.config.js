import { defineConfig } from 'vite';

export default defineConfig({
  // Root is the workspace root (index.html lives here)
  root: '.',

  // Public directory for static assets
  publicDir: 'public',

  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Emit source maps for easier debugging
    sourcemap: true,
    // Increase chunk warning threshold slightly for our asset-heavy app
    chunkSizeWarningLimit: 600,
  },

  server: {
    port: 5173,
    open: true,
  },

  // Ensure ES module output
  esbuild: {
    target: 'es2020',
  },
});
