import { invoke } from "@tauri-apps/api/core";
import { MemoryStorage, STORAGE_KEY, Workspace } from "./storage";

export async function loadAndroidWorkspace(): Promise<Workspace> {
  const raw = await invoke<string | null>("android_load_workspace");
  const storage = new MemoryStorage();
  if (raw !== null) storage.setItem(STORAGE_KEY, raw);
  return new Workspace(storage, true, (contents) =>
    invoke("android_save_workspace", { contents }),
  );
}
