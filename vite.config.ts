import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
// Relative paths let the built app run from any folder, including GitHub Pages.
export default defineConfig({ base: "./", plugins: [react()], build: { target: "es2023", chunkSizeWarningLimit: 1500 }, test: { environment: "node" } });
