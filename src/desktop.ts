import {
  noteNames,
  readWorkspace,
  readWorkspaceFiles,
  workspaceFiles,
} from "./workspaceFiles";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { z } from "zod";
import { apply, syncAchievements, validateState } from "./domainClient";
import type { Action, State } from "./model";
import { structureYaml, simpleYaml } from "./export";
import { MemoryStorage, STORAGE_KEY, Workspace } from "./storage";
import { host } from "./host";

export const desktopEnabled = host === "desktop";
const pendingSchema = z.array(
  z.object({ filename: z.string(), contents: z.string() }),
);
const sessionSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(/^[0-9a-f]{32}$/),
  title: z.string(),
  startedAt: z.number().int().nonnegative().safe(),
  endedAt: z.number().int().nonnegative().safe(),
  durationMs: z.number().int().positive().safe(),
  periods: z.array(
    z.object({
      start: z.number().int().nonnegative().safe(),
      end: z.number().int().nonnegative().safe(),
    }),
  ),
});
const loadedSchema = z.object({
  directory: z.string(),
  yaml: z.string().nullable(),
  notes: z.record(z.string(), z.string()),
  backup_error: z.string().nullable().optional(),
});
export type DiskWorkspace = z.infer<typeof loadedSchema>;
export { noteNames } from "./workspaceFiles";
export function diskState(loaded: DiskWorkspace): State {
  return readWorkspace(loaded.yaml, loaded.notes);
}
export function diskPayload(state: State, now: number) {
  return {
    ...workspaceFiles(
      state,
      state.focus?.runningSince != null
        ? Math.max(now, state.focus.runningSince)
        : undefined,
    ),
    structure: structureYaml(state, now),
    simple: simpleYaml(state, now),
  };
}

export type FocusRecoveryChoice = "all" | "checkpoint" | "discard";

export class DesktopWorkspace extends Workspace {
  readonly directory: string;
  readonly interruptedFocus: {
    title: string;
    checkpointAt: number;
    reopenedAt: number;
    hasCheckpoint: boolean;
  } | null;
  backupError: string | null = null;
  timerError: string | null = null;
  syncError: string | null = null;
  private lastSavedAt: number | null = null;
  getLastSavedAt = (): number | null => this.lastSavedAt;
  private queue: Promise<void> = Promise.resolve();
  constructor(loaded: DiskWorkspace) {
    const storage = new MemoryStorage();
    const { state, focusCheckpointAt } = readWorkspaceFiles(
      loaded.yaml,
      loaded.notes,
    );
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    super(storage);
    this.directory = loaded.directory;
    const focus = state.focus;
    const runningSince = focus?.runningSince;
    this.interruptedFocus = null;
    if (focus && runningSince != null) {
      const reopenedAt = Math.max(Date.now(), runningSince);
      this.interruptedFocus = {
        title:
          state.nodes.find((node) => node.id === focus.nodeId)?.title ??
          focus.title,
        checkpointAt: Math.min(
          reopenedAt,
          Math.max(runningSince, focusCheckpointAt ?? runningSince),
        ),
        reopenedAt,
        hasCheckpoint: focusCheckpointAt !== undefined,
      };
    }
  }
  async recoverFocus(choice: FocusRecoveryChoice): Promise<void> {
    const interrupted = this.interruptedFocus;
    if (!interrupted) return;
    if (choice === "discard") {
      await this.commit({ type: "discard" }, interrupted.reopenedAt);
    } else {
      await this.commit(
        { type: "pause" },
        choice === "all" ? interrupted.reopenedAt : interrupted.checkpointAt,
      );
    }
  }
  private enqueue(work: () => Promise<void>): Promise<void> {
    const pending = this.queue.then(work);
    this.queue = pending.catch(() => {});
    return pending;
  }
  private async persist(state: State): Promise<void> {
    const pending = pendingSchema.parse(
      await invoke("desktop_pending_sessions", { directory: this.directory }),
    );
    const imported: string[] = [];
    const errors: string[] = [];
    for (const entry of pending) {
      try {
        const { version, ...session } = sessionSchema.parse(
          JSON.parse(entry.contents) as unknown,
        );
        void version;
        if (entry.filename !== `${session.id}.json`)
          throw new Error("Session identity does not match its filename.");
        state = apply(
          state,
          { ...session, id: `hiper-${session.id}`, type: "importSession" },
          Date.now(),
        );
        imported.push(entry.filename);
      } catch (reason: unknown) {
        errors.push(`${entry.filename}: ${String(reason)}`);
      }
    }
    this.syncError = errors.length
      ? `hiper sessions pending: ${errors.join("; ")}`
      : null;
    const now = Date.now();
    state = syncAchievements(state, now, state.achievements === undefined);
    const loaded = loadedSchema.parse(
      await invoke("desktop_save", {
        directory: this.directory,
        request: {
          ...diskPayload(state, now),
          imported_sessions: imported,
        },
      }),
    );
    const raw = JSON.stringify(diskState(loaded));
    this.backupError = loaded.backup_error ?? null;
    // Publish save details with the snapshot, so status subscribers see the
    // completed disk write rather than an optimistic timestamp.
    this.lastSavedAt = Date.now();
    super.replace(raw);
  }
  override commit(action: Action, now: number): Promise<void> {
    return this.enqueue(() =>
      this.persist(
        syncAchievements(apply(this.getSnapshot(), action, now), now, false),
      ),
    );
  }
  override replace(raw: string): Promise<void> {
    return this.enqueue(() => {
      let next = validateState(JSON.parse(raw) as unknown);
      if (next.achievements === undefined)
        next = syncAchievements(next, Date.now(), true);
      return this.persist(next);
    });
  }
  override clear(): Promise<void> {
    return this.replace(
      JSON.stringify({
        version: 1,
        trees: [],
        nodes: [],
        sessions: [],
        focus: null,
        achievements: [],
      }),
    );
  }
  flush(): Promise<void> {
    return this.enqueue(() => this.persist(this.getSnapshot()));
  }
  async openNote(id: string): Promise<void> {
    await this.flush();
    const name = noteNames(this.getSnapshot()).get(id);
    if (!name) throw new Error("Vertex no longer exists.");
    await invoke("desktop_open_note", { name, directory: this.directory });
  }
}
async function enableAutomaticBackups(
  workspace: DesktopWorkspace,
): Promise<void> {
  try {
    await invoke("desktop_enable_backups");
    workspace.timerError = null;
  } catch (reason: unknown) {
    workspace.timerError = `Background backup timer could not be configured: ${String(reason)}`;
  }
}
export async function loadDesktop(): Promise<DesktopWorkspace | null> {
  const raw: unknown = await invoke("desktop_load");
  if (raw === null) return null;
  const workspace = new DesktopWorkspace(loadedSchema.parse(raw));
  await enableAutomaticBackups(workspace);
  return workspace;
}
export async function chooseDesktop(
  current?: DesktopWorkspace,
): Promise<DesktopWorkspace | null> {
  await current?.flush();
  const directory = await open({
    directory: true,
    multiple: false,
    title: "Choose hyperforest data directory",
  });
  if (!directory) return null;
  const loaded = loadedSchema.parse(
    await invoke("desktop_select", { directory }),
  );
  try {
    if (current?.directory === loaded.directory) return current;
    const workspace = new DesktopWorkspace(loaded);
    if (loaded.yaml === null && current)
      await workspace.replace(JSON.stringify(current.getSnapshot()));
    else if (!workspace.interruptedFocus) await workspace.flush();
    await enableAutomaticBackups(workspace);
    return workspace;
  } catch (reason: unknown) {
    if (current)
      await invoke("desktop_select", { directory: current.directory });
    throw reason;
  }
}
