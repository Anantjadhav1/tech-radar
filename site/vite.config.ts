import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Relative addresses work both on a laptop and under /tech-radar/ on GitHub Pages.
  base: "./",
});
