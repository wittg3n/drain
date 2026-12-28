import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

// drain is Tauri v2 compatible:
// - relative asset paths (base: './') so the bundle loads from tauri://
// - fixed dev port, no screen clearing
export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // src-tauri/target holds gigabytes of Rust build artifacts; cargo
    // locks its .exe outputs while compiling, and fs.watch on Windows
    // throws EBUSY on locked files — which kills the vite process.
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: "es2021",
    sourcemap: false,
    outDir: "dist",
  },
});
