import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { visualizer } from "rollup-plugin-visualizer";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    mode === "analyze" &&
      visualizer({
        open: true,
        filename: "dist/stats.html",
        gzipSize: true,
        brotliSize: true,
      }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
      "/uploads": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
  },
  // strip console/debugger from production bundles (dev keeps them)
  esbuild: mode === "production" ? { drop: ["console", "debugger"] } : {},
  build: {
    minify: "esbuild",
    rollupOptions: {
      output: {
        // React (incl. jsx-runtime) and three.js get stable vendor chunks.
        // MUI is left to automatic splitting: forcing it into one chunk made
        // Rollup park shared helpers there, so public pages preloaded MUI.
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (
            /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(
              id,
            )
          )
            return "react-vendor";
          if (/[\\/]node_modules[\\/]three[\\/]/.test(id))
            return "three-vendor";
        },
      },
    },
  },
}));
