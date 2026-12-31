import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
export default defineConfig({ base: "./", plugins: [react({ jsxImportSource: "@/plain" }), tailwindcss()], resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } }, build: { chunkSizeWarningLimit: 2500 } });
