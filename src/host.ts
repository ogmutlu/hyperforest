/// <reference types="vite/client" />

import { isTauri } from "@tauri-apps/api/core";

export const host = !isTauri()
  ? "web"
  : import.meta.env.TAURI_ENV_PLATFORM === "android"
    ? "android"
    : "desktop";
