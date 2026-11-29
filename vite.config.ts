import { defineConfig } from "vite";
export default defineConfig({
  base: process.env.TAURI_ENV_PLATFORM ? "./" : "/hyperforest/",
  envPrefix: ["VITE_", "TAURI_ENV_PLATFORM"],
  clearScreen: false,
});
