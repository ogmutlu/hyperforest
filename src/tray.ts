import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { DesktopWorkspace } from "./desktop";
import { focusElapsed, todayTime } from "./domainClient";
import { focusDayColor, formatTime } from "./presentation";

export async function connectTray(
  workspace: DesktopWorkspace | null,
  report: (error: string) => void,
): Promise<() => void> {
  let quitting = false;
  let connected = true;
  let updates: Promise<void> = Promise.resolve();
  let actions: Promise<void> = Promise.resolve();
  const sync = (): void => {
    const snapshot = workspace?.getSnapshot();
    const focus = snapshot?.focus;
    const now = Date.now();
    const payload = {
      focusName: focus
        ? (snapshot?.nodes.find((vertex) => vertex.id === focus.nodeId)
            ?.title ?? focus.title)
        : "No active focus",
      timer: formatTime(focus ? focusElapsed(focus, now) : 0),
      today: snapshot ? focusDayColor(todayTime(snapshot, now)) : null,
      running: !!focus && focus.runningSince !== null,
      paused: !!focus && focus.runningSince === null,
    };
    updates = updates
      .then(async () => {
        if (connected) await invoke("desktop_tray_state", payload);
      })
      .catch((reason: unknown) => report(String(reason)));
  };
  const unlisten = await listen<string>(
    "hyperforest-tray-action",
    (event) => {
      actions = actions
        .then(async () => {
          if (!connected || quitting) return;
          const focus = workspace?.getSnapshot().focus;
          if (event.payload === "open-widget")
            await invoke("desktop_open_widget");
          const action = event.payload;
          const paused = focus?.runningSince === null;
          if (!focus && action === "toggle-focus") {
            await invoke("desktop_show_window");
          } else if (
            focus &&
            paused &&
            (action === "resume" || action === "toggle-focus")
          ) {
            await workspace!.commit(
              { type: "start", id: focus.nodeId },
              Date.now(),
            );
          } else if (
            focus &&
            !paused &&
            (action === "pause" || action === "toggle-focus")
          ) {
            await workspace!.commit({ type: "pause" }, Date.now());
          }
          if (event.payload === "finish" && focus)
            await workspace!.commit(
              { type: "finish", id: crypto.randomUUID() },
              Date.now(),
            );
          if (event.payload === "quit") {
            quitting = true;
            if (focus && focus.runningSince !== null)
              await workspace!.commit({ type: "pause" }, Date.now());
            await workspace?.flush();
            await invoke("desktop_quit");
          }
        })
        .catch((reason: unknown) => {
          quitting = false;
          report(String(reason));
          void invoke("desktop_show_window").catch(() => {});
        });
    },
    { target: "main" },
  );
  const unsubscribe = workspace?.subscribe(sync);
  const interval = setInterval(sync, 1000);
  sync();
  return () => {
    connected = false;
    clearInterval(interval);
    unsubscribe?.();
    unlisten();
  };
}
