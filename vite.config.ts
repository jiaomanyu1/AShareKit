import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "fix-file-protocol",
      transformIndexHtml: {
        order: "post",
        handler(html) {
          return html
            .replace(/\s+crossorigin/g, "")
            .replace(/<script type="module"/g, "<script defer");
        }
      }
    }
  ],
  server: {
    port: 5173,
    strictPort: true
  },
  build: {
    target: "es2015",
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: "iife",
        entryFileNames: "assets/[name].[hash].js",
        chunkFileNames: "assets/[name].[hash].js",
        assetFileNames: "assets/[name].[hash][extname]"
      }
    }
  }
});
