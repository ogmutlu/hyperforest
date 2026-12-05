import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

interface WidgetState {
  focusName: string;
  timer: string;
  running: boolean;
  paused: boolean;
}

export function FocusWidget() {
  const [state, setState] = useState<WidgetState>();
  const [error, setError] = useState("");
  useEffect(() => {
    const subscription = listen<WidgetState>(
      "hyperforest-widget-state",
      ({ payload }) => {
        setState(payload);
      },
      { target: "focus-widget" },
    );
    void subscription.catch((reason: unknown) => setError(String(reason)));
    return () => {
      void subscription.then((unlisten) => unlisten()).catch(() => {});
    };
  }, []);

  const dispatch = (action: "open" | "toggle-focus" | "finish") => {
    setError("");
    void invoke("desktop_widget_action", { action }).catch((reason: unknown) =>
      setError(String(reason)),
    );
  };
  return (
    <main className="focus-widget">
      <header>
        <span>
          {state?.running
            ? "Focusing"
            : state?.paused
              ? "Paused"
              : state
                ? "Ready"
                : "Connecting…"}
        </span>
        <strong role="timer">{state?.timer ?? "—"}</strong>
      </header>
      <h1 title={state?.focusName}>{state?.focusName ?? "Hyperforest"}</h1>
      <div className="focus-widget-controls">
        {(state?.running || state?.paused) && (
          <>
            <button
              className="primary-button"
              onClick={() => dispatch("toggle-focus")}
            >
              {state.running ? "Pause" : "Resume"}
            </button>
            <button className="quiet-button" onClick={() => dispatch("finish")}>
              Save &amp; finish
            </button>
          </>
        )}
        <button className="quiet-button" onClick={() => dispatch("open")}>
          Open forest
        </button>
      </div>
      {error && <small role="alert">{error}</small>}
    </main>
  );
}
