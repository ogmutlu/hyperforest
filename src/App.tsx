import { TodayCounter } from "./Clock";
import { SessionHistory } from "./SessionHistory";
import { FocusSession } from "./FocusSession";
import { ActionMenu } from "./ActionMenu";
import { TutorialButton } from "./TutorialContext";
import { VertexFields } from "./VertexFields";
import { VertexDetails } from "./VertexDetails";
import { InspectorNotes } from "./InspectorNotes";
import { HabitHistoryEditor } from "./HabitHistoryEditor";
import { VertexContextMenu } from "./VertexContextMenu";
import type { VertexMenuItem } from "./VertexContextMenu";
import { AchievementToast, announceAchievement } from "./AchievementToast";
import type { ToastNotice } from "./AchievementToast";
import {
  AchievementsDialog,
  formatAchievementProgress,
} from "./AchievementsDialog";
import {
  FIRST_HOUR_DAILY_WIN,
  isEarlyDailyFocusWin,
  loadAchievementPrefs,
  loadSeenDailyWins,
  saveAchievementPrefs,
  saveSeenDailyWins,
} from "./achievementPrefs";
import { focusDay } from "./calendar";
import {
  defaultVertex,
  thoughtText,
  thoughtTitle,
  VERTEX_KINDS,
} from "./vertices";
import {
  createContext,
  useCallback,
  useMemo,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CSSProperties, FormEvent } from "react";
import {
  DEFAULT_COLORS,
  assignedNodeColors,
  assignedNodeColor as nodeColor,
  formatTime,
  shortTime,
} from "./presentation";
import {
  canLinkTree,
  evaluateAchievements,
  focusElapsed,
  subtreeIds,
  todayTime,
  totals,
} from "./domainClient";
import type { Action, GoalNode, State, VertexSettings } from "./model";
import { DesktopWorkspace, desktopEnabled } from "./desktop";
import { invoke } from "@tauri-apps/api/core";
import { host } from "./host";
import { openDesktopArchive, saveArchive } from "./archiveTransfer";
import { exportArchive, archiveBackup } from "./export";
import { useGraphView } from "./graphView";
import { Graph } from "./Graph";
import { Icon } from "./icons";
import type { IconName } from "./icons";
import { STORAGE_KEY, transact, Workspace } from "./storage";

function download(name: string, text: string, type = "application/json"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const ErrorContext = createContext("");

export function Dialog({
  children,
  close,
  label,
  className = "",
  initialFocus,
}: {
  children: React.ReactNode;
  close?: () => void;
  label: string;
  className?: string;
  initialFocus?: React.RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const error = useContext(ErrorContext);
  useLayoutEffect(() => {
    const previousFocus = document.activeElement;
    ref.current?.showModal();
    initialFocus?.current?.focus({ preventScroll: true });
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, [initialFocus]);
  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        close?.();
      }}
    >
      {close && (
        <button
          className="icon-button dialog-close"
          aria-label="Close dialog"
          onClick={close}
        >
          <Icon name="close" />
        </button>
      )}
      {children}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
function NodeName({
  node,
  renaming,
  setRenaming,
  editing,
  busy,
  run,
  openThought,
}: {
  node: GoalNode;
  renaming: boolean;
  setRenaming: (active: boolean) => void;
  editing: boolean;
  busy: boolean;
  run: (action: Action) => Promise<boolean>;
  openThought: () => void;
}) {
  if (!renaming)
    return (
      <h2 className="node-heading">
        <button
          className="rename-name"
          title={node.title}
          aria-label={
            node.vertex?.kind === "thought"
              ? "Edit selected thought"
              : "Rename selected vertex"
          }
          disabled={
            (!editing && node.vertex?.kind !== "thought") ||
            busy ||
            node.finishedAt !== undefined
          }
          onClick={() => {
            if (node.vertex?.kind === "thought") {
              openThought();
              return;
            }
            setRenaming(true);
          }}
        >
          {node.vertex?.kind === "thought"
            ? thoughtTitle(thoughtText(node))
            : node.title}
          <Icon
            name="pencil"
            size={14}
            style={{ visibility: editing ? "visible" : "hidden" }}
          />
        </button>
      </h2>
    );
  return (
    <RenameForm
      node={node}
      run={run}
      busy={busy}
      close={() => setRenaming(false)}
    />
  );
}
function RenameForm({
  node,
  run,
  busy,
  close,
}: {
  node: GoalNode;
  run: (action: Action) => Promise<boolean>;
  busy: boolean;
  close: () => void;
}) {
  const [name, setName] = useState(node.title);
  const original = useRef(node);
  return (
    <form
      className="inline-rename"
      onSubmit={(event) => {
        event.preventDefault();
        const snapshot = original.current;
        void run({
          type: "edit",
          id: snapshot.id,
          title: name,
          notes: snapshot.notes,
          estimateMinutes: snapshot.estimateMinutes,
          expected: {
            title: snapshot.title,
            notes: snapshot.notes,
            estimateMinutes: snapshot.estimateMinutes,
          },
        }).then((success) => {
          if (success) close();
        });
      }}
    >
      <input
        autoFocus
        aria-label="Vertex name"
        required
        maxLength={100}
        value={name}
        disabled={busy}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close();
          }
        }}
      />
      <button
        type="submit"
        className="icon-button"
        aria-label="Save vertex name"
        disabled={busy}
      >
        <Icon name="check" />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label="Cancel rename"
        onClick={close}
      >
        <Icon name="close" />
      </button>
    </form>
  );
}

function EditDialog({
  state,
  node,
  close,
  run,
  editing,
  openFile,
}: {
  openFile?: (() => Promise<void>) | undefined;
  editing: boolean;
  state: State;
  node: GoalNode;
  close: () => void;
  run: (action: Action) => Promise<boolean>;
}) {
  const original = useRef(node);
  const [title, setTitle] = useState(node.title);
  const [notes, setNotes] = useState(node.notes);
  const [estimate, setEstimate] = useState(
    node.estimateMinutes ? String(node.estimateMinutes) : "",
  );
  const tree = state.trees.find((item) => item.id === node.treeId);
  const save = (): Promise<boolean> =>
    run({
      type: "edit",
      id: original.current.id,
      expected: {
        title: original.current.title,
        notes: original.current.notes,
        estimateMinutes: original.current.estimateMinutes,
      },
      title,
      estimateMinutes: Number(estimate),
      notes,
    });
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (await save()) close();
  };
  const filename =
    `${tree?.title ?? "Hypertree"}${node.id === node.treeId ? "" : ` - ${title}`}.md`.replaceAll(
      "/",
      "-",
    );
  return (
    <Dialog close={close} label="Edit goal and notes">
      <div className="eyebrow">A PLACE FOR YOUR THOUGHTS</div>
      <h2>Give this step some shape.</h2>
      <form
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <label>
          Goal name
          <input
            autoFocus
            disabled={!editing || node.vertex?.kind === "thought"}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={100}
            required
          />
        </label>
        {editing &&
          node.finishedAt === undefined &&
          !["thought", "bucket", "reading"].includes(
            node.vertex?.kind ?? "vanilla",
          ) && (
            <label>
              Time estimate (minutes)
              <input
                type="number"
                min="0"
                step="any"
                value={estimate}
                placeholder="No estimate"
                onChange={(event) => setEstimate(event.target.value)}
              />
            </label>
          )}
        <label>
          Markdown notes
          <textarea
            aria-label="Markdown notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder={
              "# A thought to come back to\n\nWhat matters about this step?"
            }
            rows={8}
          />
        </label>
        <div className="dialog-actions">
          {openFile && (
            <button
              type="button"
              className="quiet-button"
              onClick={() => {
                void save()
                  .then(async (success) => {
                    if (success) {
                      await openFile();
                      close();
                    }
                  })
                  .catch(() => {});
              }}
            >
              Open Markdown file
            </button>
          )}
          <button
            type="button"
            className="quiet-button"
            onClick={() => download(filename, notes, "text/markdown")}
          >
            <Icon name="download" /> {filename}
          </button>
          <button type="submit" className="primary-button">
            Save changes <Icon name="check" />
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function App({
  workspace,
  showSaveStatus = true,
  practice = false,
}: {
  workspace: Workspace;
  showSaveStatus?: boolean;
  practice?: boolean;
}) {
  const state = useSyncExternalStore(
    workspace.subscribe,
    workspace.getSnapshot,
  );
  const [treeId, setTreeId] = useState(
    state.focus?.treeId ?? state.trees[0]?.id ?? "",
  );
  const [selected, setSelected] = useState<string | null>(
    state.trees[0]?.id ?? null,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [focusMinimized, setFocusMinimized] = useState(false);
  const [dialog, setDialog] = useState<
    | "tree"
    | "child"
    | "vertex"
    | "color"
    | "edit"
    | "delete"
    | "complete"
    | "tabs"
    | "options"
    | "history"
    | "vertexHistory"
    | "achievements"
    | "habitHistory"
    | "clear"
    | "import"
    | null
  >(null);
  const [focusedAchievementIds, setFocusedAchievementIds] = useState<string[]>(
    [],
  );
  const [habitHistoryDate, setHabitHistoryDate] = useState<string | undefined>(
    undefined,
  );
  const [achievementPrefs, setAchievementPrefs] = useState(() =>
    practice
      ? { popups: false, sound: false, duringFocus: false }
      : loadAchievementPrefs(),
  );
  const [toastQueue, setToastQueue] = useState<ToastNotice[]>([]);
  const previousUnlockedIds = useRef<Set<string>>(
    new Set((state.achievements ?? []).map((item) => item.id)),
  );
  const suppressNextAchievementToast = useRef(false);
  const dailyNoticesSeen = useRef<{ day: string; ids: Set<string> } | null>(
    null,
  );
  const shiftToast = useCallback((key: string) => {
    setToastQueue((queue) => queue.filter((notice) => notice.key !== key));
  }, []);
  const updateAchievementPrefs = useCallback(
    (next: typeof achievementPrefs) => {
      setAchievementPrefs(next);
      if (!practice) saveAchievementPrefs(next);
    },
    [practice],
  );
  const focus = state.focus;
  const running = focus?.runningSince != null;
  const notifyDuringFocus =
    running && achievementPrefs.duringFocus && achievementPrefs.popups;
  const achievementEvaluation = useMemo(
    () => (practice ? null : evaluateAchievements(state, Date.now())),
    [state, practice],
  );
  useEffect(() => {
    if (practice) return;
    const count = workspace.consumeBackfilledCount();
    if (count > 0 && achievementPrefs.popups) {
      setToastQueue((queue) => [
        ...queue,
        {
          key: `backfill-${Date.now()}`,
          kind: "summary",
          tier: "gold",
          icon: "trophy",
          eyebrow: "ACHIEVEMENTS ADDED",
          title: `${count} achievement${count === 1 ? "" : "s"} unlocked from your history`,
          subtitle: "Click to open your Trophy Hall.",
          shimmer: true,
        },
      ]);
    }
  }, [workspace, practice, achievementPrefs.popups]);
  useEffect(() => {
    if (practice || !achievementEvaluation) return;
    const currentIds = new Set(
      (state.achievements ?? []).map((item) => item.id),
    );
    const prev = previousUnlockedIds.current;
    previousUnlockedIds.current = currentIds;
    const seenForDay = (day: string) => {
      if (dailyNoticesSeen.current?.day !== day) {
        dailyNoticesSeen.current = { day, ids: loadSeenDailyWins(day) };
      }
      return dailyNoticesSeen.current.ids;
    };
    if (suppressNextAchievementToast.current) {
      suppressNextAchievementToast.current = false;
      const dayKey = focusDay(Date.now());
      const seen = seenForDay(dayKey);
      for (const win of achievementEvaluation.daily) {
        if (win.completed) seen.add(win.id);
      }
      saveSeenDailyWins(dayKey, seen);
      return;
    }
    const notices: ToastNotice[] = [];
    const lookup = new Map(
      [...achievementEvaluation.core, ...achievementEvaluation.endless].map(
        (item) => [item.id, item],
      ),
    );
    for (const id of currentIds) {
      if (prev.has(id)) continue;
      const item = lookup.get(id);
      if (!item) continue;
      notices.push({
        key: `${item.id}-${item.unlockedAt ?? Date.now()}`,
        achievementIds: [item.id],
        kind: item.endless ? "endless" : "achievement",
        tier: item.tier,
        icon: item.icon as IconName,
        eyebrow: item.endless ? "ENDLESS MILESTONE" : "ACHIEVEMENT UNLOCKED",
        title: item.title,
        subtitle: item.description,
        shimmer:
          item.tier === "gold" ||
          item.tier === "platinum" ||
          item.hidden ||
          item.endless,
      });
    }
    const publish = (newNotices: ToastNotice[]) => {
      if (newNotices.length === 0 || !achievementPrefs.popups) return;
      const firstLiveNotice = notifyDuringFocus
        ? (newNotices.find(
            (notice) => notice.achievementIds?.[0] === FIRST_HOUR_DAILY_WIN,
          ) ?? newNotices[0])
        : undefined;
      if (firstLiveNotice) {
        setFocusedAchievementIds(firstLiveNotice.achievementIds ?? []);
        setDialog("achievements");
        announceAchievement(firstLiveNotice, achievementPrefs.sound);
        if (desktopEnabled) void invoke("desktop_show_window").catch(() => {});
        return;
      }
      setToastQueue((queue) => [...queue, ...newNotices]);
    };
    const collectDaily = (now: number, queue: ToastNotice[]) => {
      const dayKey = focusDay(now);
      const seen = seenForDay(dayKey);
      const daily = evaluateAchievements(state, now).daily;
      const liveTime = notifyDuringFocus ? todayTime(state, now) : 0;
      const completed = daily.filter(
        (win) =>
          win.completed || (win.unit === "duration" && liveTime >= win.target),
      );
      const reachedHour = completed.some(
        (win) => win.id === FIRST_HOUR_DAILY_WIN,
      );
      const bundled =
        achievementPrefs.duringFocus && reachedHour
          ? completed.filter(
              (win) => isEarlyDailyFocusWin(win.id) && !seen.has(win.id),
            )
          : [];
      for (const win of bundled) seen.add(win.id);
      let changed = bundled.length > 0;
      for (const win of completed) {
        if (
          seen.has(win.id) ||
          (achievementPrefs.duringFocus && isEarlyDailyFocusWin(win.id))
        )
          continue;
        seen.add(win.id);
        changed = true;
        const earlier = win.id === FIRST_HOUR_DAILY_WIN ? bundled : [];
        queue.push({
          key: `${dayKey}-${win.id}`,
          achievementIds: [win.id, ...earlier.map((item) => item.id)],
          kind: "daily",
          tier: "daily",
          icon: "flame",
          eyebrow: earlier.length ? "DAILY WINS" : "DAILY WIN",
          title: [...earlier, win].map((item) => item.title).join(" · "),
          subtitle: win.description,
        });
      }
      if (changed) saveSeenDailyWins(dayKey, seen);
    };
    collectDaily(Date.now(), notices);
    publish(notices);
    if (!notifyDuringFocus) return;
    const timer = setInterval(() => {
      const dailyNotices: ToastNotice[] = [];
      collectDaily(Date.now(), dailyNotices);
      publish(dailyNotices);
    }, 1000);
    return () => clearInterval(timer);
  }, [
    state,
    achievementEvaluation,
    practice,
    achievementPrefs.popups,
    achievementPrefs.sound,
    achievementPrefs.duringFocus,
    notifyDuringFocus,
  ]);
  const displayedAchievementEvaluation =
    dialog === "achievements" &&
    achievementEvaluation &&
    focus &&
    achievementPrefs.duringFocus
      ? (() => {
          const now = Date.now();
          const evaluation = evaluateAchievements(state, now);
          const liveTime = todayTime(state, now);
          return {
            ...evaluation,
            daily: evaluation.daily.map((win) =>
              win.unit === "duration" && !win.completed
                ? {
                    ...win,
                    current: liveTime,
                    completed: liveTime >= win.target,
                  }
                : win,
            ),
          };
        })()
      : achievementEvaluation;
  const achievementSummary = useMemo(() => {
    if (!achievementEvaluation) return null;
    const coreUnlocked = achievementEvaluation.core.filter(
      (item) => item.unlockedAt !== null,
    ).length;
    const coreTotal = achievementEvaluation.core.length;
    const dailyApplicable = achievementEvaluation.daily.filter(
      (item) => item.applicable,
    );
    const dailyDone = dailyApplicable.filter((item) => item.completed).length;
    const dailyTotal = dailyApplicable.length;
    return { coreUnlocked, coreTotal, dailyDone, dailyTotal };
  }, [achievementEvaluation]);
  const trophyTooltip = useMemo(() => {
    if (!achievementEvaluation || !achievementSummary) return "Achievements";
    const { coreUnlocked, coreTotal, dailyDone, dailyTotal } =
      achievementSummary;
    const next = [
      ...achievementEvaluation.core,
      ...achievementEvaluation.endless,
    ]
      .filter(
        (item) =>
          item.unlockedAt === null &&
          !item.hidden &&
          item.target > 1 &&
          item.current > 0,
      )
      .sort((a, b) => b.current / b.target - a.current / a.target)[0];
    const base = `Achievements · Core ${coreUnlocked}/${coreTotal} · Today ${dailyDone}/${dailyTotal}`;
    if (!next) return base;
    return `${base} · Next: ${next.title} (${formatAchievementProgress(next.current, next.target, next.unit)})`;
  }, [achievementEvaluation, achievementSummary]);
  const [pendingImport, setPendingImport] = useState<State | null>(null);
  const [editing, setEditing] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(() => {
    if (practice) return true;
    try {
      return localStorage.getItem("hyperforest.inspector-open") !== "false";
    } catch {
      return true;
    }
  });
  const [renaming, setRenaming] = useState(false);
  useEffect(() => setRenaming(false), [selected, editing, treeId]);
  const [contextInspector, setContextInspector] = useState(false);
  const [inspectorView, setInspectorView] = useState<"details" | "notes">(
    "details",
  );
  const [contextMenu, setContextMenu] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  const openContextMenu = useCallback(
    (id: string, point: { x: number; y: number }) => {
      setSelected(id);
      setContextMenu({ id, ...point });
    },
    [],
  );
  useEffect(() => {
    if (!practice && !contextInspector)
      try {
        localStorage.setItem(
          "hyperforest.inspector-open",
          String(inspectorOpen),
        );
      } catch {
        /* Keep the panel usable without preference storage. */
      }
  }, [inspectorOpen, practice, contextInspector]);
  useEffect(() => {
    setContextMenu(null);
  }, [treeId]);
  const [panelPosition, setPanelPosition] = useState<"top" | "left" | null>(
    () => {
      if (practice) return "top";
      try {
        const saved = localStorage.getItem("hyperforest.panel-position");
        return saved === "left" || saved === "top" ? saved : null;
      } catch {
        return null;
      }
    },
  );
  const [widePanel, setWidePanel] = useState(
    () => window.matchMedia("(min-width: 1001px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1001px)");
    const changed = () => setWidePanel(media.matches);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  const selectedPanelPosition = panelPosition ?? (widePanel ? "left" : "top");
  const [newName, setNewName] = useState("");
  const newNameInput = useRef<HTMLInputElement>(null);
  const newThoughtInput = useRef<HTMLTextAreaElement>(null);
  const [newVertex, setNewVertex] = useState<VertexSettings>({
    kind: "vanilla",
  });
  const [vertexSettings, setVertexSettings] = useState<VertexSettings>({
    kind: "vanilla",
  });
  const [linkedTreeId, setLinkedTreeId] = useState("");
  const [newParentId, setNewParentId] = useState("");
  const [customColor, setCustomColor] = useState("#dfc491");
  const importInput = useRef<HTMLInputElement>(null);
  const tree = state.trees.find((item) => item.id === treeId) ?? state.trees[0];
  const view = useGraphView(state, tree, !practice);
  const selectedKey =
    selected && view.sources.has(selected) ? selected : (tree?.id ?? "");
  const node = view.sources.get(selectedKey);
  const displayNode = view.nodes.find((item) => item.id === selectedKey);
  const focusNode = state.nodes.find((item) => item.id === state.focus?.nodeId);
  const time = useMemo(() => totals(state, null, Date.now()), [state]);
  const bucketSelected = node?.vertex?.kind === "bucket";
  const listedVertices = view.nodes.filter((item) =>
    bucketSelected
      ? item.bucketId === selectedKey
      : item.parentId === selectedKey,
  );
  const parentSource = view.sources.get(newParentId);
  const destinationId =
    parentSource?.linkedTreeId ?? parentSource?.treeId ?? tree?.id;
  const destination = state.trees.find((item) => item.id === destinationId);
  const sharedTree =
    node && node.treeId !== tree?.id
      ? state.trees.find((item) => item.id === node.treeId)
      : undefined;
  const legacyChildren =
    node?.linkedTreeId && state.nodes.some((item) => item.parentId === node.id);
  const color = node ? nodeColor(node) : "#dfc491";
  const colors = node ? assignedNodeColors(node) : [color];
  const run = useCallback(
    async (action: Action): Promise<boolean> => {
      setBusy(true);
      try {
        await transact(() => workspace.commit(action, Date.now()));
        setError("");
        return true;
      } catch (exception: unknown) {
        setError(
          exception instanceof Error
            ? exception.message
            : "Could not save your changes.",
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [workspace],
  );
  useEffect(() => {
    const refresh = (): void => {
      try {
        workspace.refresh();
      } catch (exception: unknown) {
        setError(
          exception instanceof Error
            ? exception.message
            : "Could not refresh workspace.",
        );
      }
    };
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
    };
  }, [workspace]);
  useEffect(() => {
    if (practice) return;
    if (!focus) {
      document.title = "hyperforest — a little structure";
      return;
    }
    const updateTitle = (): void => {
      document.title = `${running ? "" : "Paused · "}${formatTime(focusElapsed(focus, Date.now()))} — hyperforest`;
    };
    updateTitle();
    if (!running) return;
    const timer = setInterval(updateTitle, 1000);
    return () => clearInterval(timer);
  }, [running, focus, practice]);
  const start = async (key: string): Promise<void> => {
    const source = view.sources.get(key);
    if (source && (await run({ type: "start", id: source.id }))) {
      setSelected(key);
      setFocusMinimized(false);
    }
  };
  const contextNode = contextMenu
    ? view.sources.get(contextMenu.id)
    : undefined;
  const contextItems: VertexMenuItem[] = contextNode
    ? [
        {
          label:
            contextNode.vertex?.kind === "bucket" ? "Show contents" : "Details",
          icon: contextNode.vertex?.kind === "bucket" ? "bucket" : "sidebar",
          action: "details",
        },
        { label: "Notes", icon: "notes", action: "notes" },
        { label: "Session history", icon: "history", action: "vertexHistory" },
        ...(contextNode.vertex?.kind !== "thought"
          ? [
              {
                label: "Rename",
                icon: "pencil" as const,
                action: "rename",
                disabled: busy || contextNode.finishedAt !== undefined,
              },
            ]
          : []),
        ...(contextNode.vertex?.kind === "thought"
          ? [
              {
                label: "Open thought",
                icon: "thought" as const,
                action: "thought",
              },
            ]
          : []),
        ...(contextNode.vertex?.kind === "habit"
          ? [
              {
                label: contextNode.vertex.measure
                  ? "Log habit value"
                  : "Record repetition",
                icon: "plus" as const,
                action: contextNode.vertex.measure ? "details" : "recordHabit",
                disabled: busy || contextNode.finishedAt !== undefined,
              },
              ...(contextNode.vertex.measure
                ? [
                    {
                      label: "Edit target",
                      icon: "pencil" as const,
                      action: "habitTarget",
                      disabled: busy || contextNode.finishedAt !== undefined,
                    },
                  ]
                : []),
            ]
          : []),
        ...(contextNode.vertex?.kind === "deadline"
          ? [
              {
                label: "Change deadline",
                icon: "deadline" as const,
                action: "deadline",
                disabled: busy || contextNode.finishedAt !== undefined,
              },
            ]
          : []),
        {
          label: "Focus",
          icon: "play",
          action: "focus",
          disabled: busy || contextNode.finishedAt !== undefined,
        },
        ...(editing
          ? [
              {
                label: "Color",
                icon: "palette" as const,
                action: "color",
                disabled: busy || contextNode.finishedAt !== undefined,
              },
              {
                label: "Finish subgoal",
                icon: "finish" as const,
                action: "complete",
                disabled:
                  busy ||
                  contextNode.id === contextNode.treeId ||
                  contextNode.finishedAt !== undefined,
              },
              {
                label:
                  contextNode.id === contextNode.treeId
                    ? "Delete hypertree"
                    : "Delete subtree",
                icon: "trash" as const,
                action: "delete",
                disabled: busy || contextNode.finishedAt !== undefined,
              },
            ]
          : []),
      ]
    : [];
  const chooseContextAction = (action: string) => {
    if (!contextNode || !contextMenu) return;
    setContextMenu(null);
    setSelected(contextMenu.id);
    switch (action) {
      case "vertexHistory":
        setDialog("vertexHistory");
        break;
      case "rename":
      case "details":
        setRenaming(action === "rename");
        setContextInspector((transient) => transient || !inspectorOpen);
        setInspectorView("details");
        setInspectorOpen(true);
        break;
      case "notes":
        setContextInspector((transient) => transient || !inspectorOpen);
        setInspectorView("notes");
        setInspectorOpen(true);
        break;
      case "thought":
        setVertexSettings({ kind: "thought", text: thoughtText(contextNode) });
        setDialog("vertex");
        break;
      case "focus":
        void start(contextMenu.id);
        break;
      case "color":
        setCustomColor(nodeColor(contextNode));
        setDialog("color");
        break;
      case "complete":
        setDialog("complete");
        break;
      case "delete":
        setDialog("delete");
        break;
      case "recordHabit":
        void run({ type: "recordHabit", id: contextNode.id });
        break;
      case "deadline":
        if (contextNode.vertex?.kind === "deadline") {
          setVertexSettings(contextNode.vertex);
          setDialog("vertex");
        }
        break;
      case "habitTarget":
        if (contextNode.vertex?.kind === "habit") {
          setVertexSettings(contextNode.vertex);
          setDialog("vertex");
        }
        break;
    }
  };
  const create = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const id = crypto.randomUUID();
    if (dialog === "tree") {
      if (await run({ type: "create", id, title: newName })) {
        setTreeId(id);
        setSelected(id);
        setDialog(null);
      }
    } else if (tree && node) {
      const thought = newVertex.kind === "thought";
      const title = thought ? thoughtTitle(newName) : newName;
      const vertex = thought
        ? { kind: "thought" as const, text: newName.trim() }
        : newVertex;
      if (
        newParentId &&
        !parentSource &&
        !thought &&
        newVertex.kind !== "bucket"
      ) {
        setError("Choose an available parent vertex.");
        return;
      }
      const action: Action =
        thought || newVertex.kind === "bucket"
          ? { type: "isolate", id, treeId: tree.id, title, vertex }
          : parentSource
            ? {
                type: "add",
                id,
                parentId: parentSource.id,
                title,
                vertex,
                ...(linkedTreeId ? { linkedTreeId } : {}),
              }
            : {
                type: "isolate",
                id,
                treeId: tree.id,
                title,
                vertex,
                ...(linkedTreeId ? { linkedTreeId } : {}),
              };
      if (await run(action)) {
        if (
          action.type === "add" &&
          (parentSource?.linkedTreeId || view.collapsed.get(newParentId))
        )
          view.fold(newParentId, false);
        setSelected(action.type === "add" ? newParentId : selectedKey);
        setEditing(true);
        setDialog(null);
      }
    }
  };
  const prepareImport = (contents: Uint8Array): void => {
    const restored = JSON.parse(archiveBackup(contents)) as State;
    setPendingImport(restored);
    setError("");
    setDialog("import");
  };
  const importFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setBusy(true);
    try {
      prepareImport(new Uint8Array(await file.arrayBuffer()));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  const importDesktop = async (): Promise<void> => {
    setBusy(true);
    try {
      const contents = await openDesktopArchive();
      if (contents) prepareImport(contents);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  const replaceFromBackup = async (): Promise<void> => {
    if (!pendingImport) return;
    setBusy(true);
    try {
      suppressNextAchievementToast.current = true;
      await transact(() => workspace.replace(JSON.stringify(pendingImport)));
      setSelected(null);
      setTreeId(workspace.getSnapshot().trees[0]?.id ?? "");
      setFocusMinimized(false);
      setPendingImport(null);
      setError("");
      setDialog(null);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  const exportWorkspace = async (): Promise<void> => {
    setBusy(true);
    try {
      if (workspace instanceof DesktopWorkspace) await workspace.flush();
      await saveArchive(exportArchive(workspace.getSnapshot(), Date.now()));
      setError("");
    } catch (reason: unknown) {
      if (!(reason instanceof DOMException && reason.name === "AbortError"))
        setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ErrorContext.Provider value={error}>
      <main>
        <header className="topbar">
          <div className="brand-today">
            <a
              className="brand"
              href="./"
              aria-label="hyperforest home"
              onClick={practice ? (event) => event.preventDefault() : undefined}
            >
              <span className="brand-icon">
                <Icon name="tree" size={21} />
              </span>
              hyperforest
            </a>
            <div
              className="header-today"
              data-testid="today-time"
              aria-label="Today's focus"
            >
              <span className="today-label">Today</span>
              <span className="today-counter">
                <TodayCounter state={state} />
              </span>
            </div>
            <button
              className="icon-button history-button"
              aria-label="Session history"
              title="Session history"
              onClick={() => setDialog("history")}
            >
              <Icon name="history" size={22} />
            </button>
            {!practice && (
              <button
                className="icon-button achievements-button"
                aria-label="Achievements"
                title={trophyTooltip}
                onClick={() => {
                  setFocusedAchievementIds([]);
                  setDialog("achievements");
                }}
              >
                <Icon name="trophy" size={20} />
                {achievementSummary && (
                  <span
                    className="achievements-status-bars"
                    data-testid="achievements-status-bars"
                    aria-hidden="true"
                  >
                    <span className="achievements-mini-row">
                      <span className="achievements-mini-track">
                        <span
                          className="achievements-mini-fill core"
                          style={{
                            width: `${achievementSummary.coreTotal ? Math.round((achievementSummary.coreUnlocked / achievementSummary.coreTotal) * 100) : 0}%`,
                          }}
                        />
                      </span>
                      <span className="achievements-mini-count">
                        {achievementSummary.coreUnlocked}/
                        {achievementSummary.coreTotal}
                      </span>
                    </span>
                    <span className="achievements-mini-row">
                      <span className="achievements-mini-track">
                        <span
                          className="achievements-mini-fill daily"
                          style={{
                            width: `${achievementSummary.dailyTotal ? Math.round((achievementSummary.dailyDone / achievementSummary.dailyTotal) * 100) : 0}%`,
                          }}
                        />
                      </span>
                      <span className="achievements-mini-count">
                        {achievementSummary.dailyDone}/
                        {achievementSummary.dailyTotal}
                      </span>
                    </span>
                  </span>
                )}
              </button>
            )}
          </div>
          <div className="top-actions">
            <button
              className="quiet-button"
              disabled={busy}
              onClick={() => {
                setNewName("");
                setLinkedTreeId("");
                setDialog("tree");
              }}
            >
              <Icon name="plus" size={16} /> New hypertree
            </button>

            {showSaveStatus && (
              <span className="saved-state" role="status">
                <i /> Saved on this device
              </span>
            )}

            {!practice && (
              <ActionMenu label="Workspace actions">
                {state.trees.length > 1 && (
                  <button
                    className="quiet-button"
                    onClick={() => setDialog("tabs")}
                  >
                    Rearrange tabs
                  </button>
                )}
                {host !== "android" && (
                  <>
                    <button
                      className="quiet-button"
                      disabled={busy}
                      onClick={() => {
                        void exportWorkspace();
                      }}
                    >
                      <Icon name="download" /> Export
                    </button>
                    <button
                      className="quiet-button"
                      disabled={busy}
                      onClick={() => {
                        if (desktopEnabled) void importDesktop();
                        else importInput.current?.click();
                      }}
                    >
                      <Icon name="upload" /> Import
                    </button>
                    <input
                      ref={importInput}
                      hidden
                      type="file"
                      accept="application/zip,.zip"
                      aria-label="Import backup"
                      onChange={(event) => {
                        void importFile(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                  </>
                )}

                <button
                  className="quiet-button danger"
                  disabled={busy}
                  onClick={() => setDialog("clear")}
                >
                  <Icon name="trash" /> Clear local data
                </button>
              </ActionMenu>
            )}
          </div>
        </header>

        <nav className="tree-tabs" role="tablist" aria-label="Goal hypertrees">
          {state.trees.map((item) => (
            <button
              key={item.id}
              role="tab"
              aria-selected={item.id === tree?.id}
              className={item.id === tree?.id ? "tree-tab current" : "tree-tab"}
              onClick={() => {
                setTreeId(item.id);
                setSelected(item.id);
              }}
            >
              <span className="tab-dot" />
              {item.title}
              <span className="tab-count">
                {
                  state.nodes.filter(
                    (goal) =>
                      goal.treeId === item.id && goal.finishedAt === undefined,
                  ).length
                }
              </span>
            </button>
          ))}
        </nav>
        {tree && node ? (
          <div
            className={`workspace${inspectorOpen && (selectedPanelPosition === "left" || inspectorView === "notes") ? " inspector-left" : ""}${!inspectorOpen ? " inspector-collapsed" : ""}`}
          >
            <aside
              className="inspector"
              id="vertex-inspector"
              hidden={!inspectorOpen}
              data-editing={editing}
              style={{ "--node-color": color } as CSSProperties}
            >
              <div className="inspector-summary">
                <div className="selection-details">
                  {sharedTree && (
                    <small className="time-label">
                      Shared from {sharedTree.title}
                    </small>
                  )}
                  {legacyChildren && (
                    <small role="alert">
                      Some older children could not sync. Check the source tree,
                      link cycles, session dates and pedantic colors.
                    </small>
                  )}
                  <NodeName
                    renaming={renaming}
                    setRenaming={setRenaming}
                    key={node.id}
                    node={node}
                    editing={editing && node.finishedAt === undefined}
                    busy={busy}
                    run={run}
                    openThought={() => {
                      setVertexSettings({
                        kind: "thought",
                        text: thoughtText(node),
                      });
                      setDialog("vertex");
                    }}
                  />
                  <button
                    className="time-stat"
                    title="View session history"
                    aria-haspopup="dialog"
                    aria-label={`View focus history for ${node.title}`}
                    onClick={() => setDialog("vertexHistory")}
                  >
                    <span>{shortTime(time.get(node.id) ?? 0)}</span>
                    <span>
                      Total focused
                      {node.estimateMinutes > 0 && (
                        <small>
                          Estimated {shortTime(node.estimateMinutes * 60000)}
                        </small>
                      )}
                    </span>
                    <Icon name="history" size={16} />
                  </button>
                </div>
                <div className="selection-actions">
                  <button
                    className="quiet-button"
                    aria-label="Edit goal"
                    disabled={busy}
                    onClick={() => setDialog("edit")}
                  >
                    <Icon name="notes" size={16} /> Notes
                  </button>
                  <button
                    className="primary-button start-button"
                    disabled={busy || node.finishedAt !== undefined}
                    onClick={() => {
                      void start(selectedKey);
                    }}
                  >
                    <Icon name="play" size={16} /> Focus
                  </button>
                </div>
              </div>

              {inspectorView === "notes" ? (
                <div className="inspector-note-view">
                  <button
                    className="quiet-button"
                    onClick={() => setInspectorView("details")}
                  >
                    <Icon name="sidebar" size={14} /> Details
                  </button>
                  <InspectorNotes
                    key={node.id}
                    node={node}
                    busy={busy}
                    run={run}
                  />
                </div>
              ) : (
                <>
                  <div className="vertex-details-slot">
                    <VertexDetails
                      key={node.id}
                      state={state}
                      node={node}
                      busy={busy}
                      editing={editing}
                      run={run}
                      changeHistory={(date) => {
                        setHabitHistoryDate(date);
                        setDialog("habitHistory");
                      }}
                      configure={() => {
                        setVertexSettings(
                          node.vertex?.kind === "thought"
                            ? { kind: "thought", text: thoughtText(node) }
                            : (node.vertex ?? { kind: "vanilla" }),
                        );
                        setDialog("vertex");
                      }}
                    />
                  </div>

                  <div
                    className="child-list"
                    role="group"
                    aria-label={
                      bucketSelected ? "Bucket contents" : "Child vertices"
                    }
                  >
                    {bucketSelected && (
                      <span className="bucket-contents-label">
                        Contents ({listedVertices.length})
                      </span>
                    )}
                    {view.collapsed.get(selectedKey) && !bucketSelected ? (
                      <button onClick={() => view.fold(selectedKey, false)}>
                        Show children
                      </button>
                    ) : listedVertices.length ? (
                      listedVertices.map((child) => (
                        <button
                          key={child.id}
                          onClick={() => setSelected(child.id)}
                        >
                          <span
                            className="child-dot"
                            style={{ background: nodeColor(child) }}
                          />
                          <span>{child.title}</span>
                          {!bucketSelected && (
                            <small>
                              {shortTime(
                                time.get(view.sources.get(child.id)!.id) ?? 0,
                              )}
                            </small>
                          )}
                        </button>
                      ))
                    ) : (
                      <span className="no-children">
                        {bucketSelected
                          ? "No vertices in this bucket yet"
                          : "No child vertices"}
                      </span>
                    )}
                  </div>
                </>
              )}
            </aside>
            <section className="map-panel">
              <button
                className="icon-button inspector-toggle"
                aria-label={
                  inspectorOpen ? "Hide vertex panel" : "Show vertex panel"
                }
                title={
                  inspectorOpen ? "Hide vertex panel" : "Show vertex panel"
                }
                aria-expanded={inspectorOpen}
                aria-controls="vertex-inspector"
                onClick={() => {
                  setContextInspector(false);
                  setInspectorOpen((open) => !open);
                }}
              >
                <Icon name="sidebar" size={18} />
              </button>
              <Graph
                key={tree.id}
                rememberView={!practice}
                editing={editing}
                state={state}
                treeId={tree.id}
                view={view}
                selected={selectedKey}
                time={time}
                select={setSelected}
                contextMenu={openContextMenu}
                emptyClick={() => {
                  if (contextInspector) {
                    setContextInspector(false);
                    setInspectorOpen(false);
                  }
                }}
                openThought={(id) => {
                  const thought = view.sources.get(id);
                  if (!thought) return;
                  setSelected(id);
                  setVertexSettings({
                    kind: "thought",
                    text: thoughtText(thought),
                  });
                  setDialog("vertex");
                }}
                start={start}
                run={run}
              />
              {editing && (
                <nav className="vertex-action-tools" aria-label="Graph editing">
                  <button
                    className="graph-tool-button"
                    aria-label="Vertex color"
                    disabled={busy || node.finishedAt !== undefined}
                    onClick={() => {
                      setCustomColor(color);
                      setDialog("color");
                    }}
                  >
                    <Icon name="palette" size={22} />
                    <span className="graph-tool-tooltip" aria-hidden="true">
                      Vertex color
                    </span>
                  </button>
                  <button
                    className="graph-tool-button"
                    aria-label="Finish goal"
                    disabled={
                      busy ||
                      node.id === node.treeId ||
                      node.finishedAt !== undefined
                    }
                    onClick={() => setDialog("complete")}
                  >
                    <Icon name="finish" size={22} />
                    <span className="graph-tool-tooltip" aria-hidden="true">
                      Finish subgoal
                    </span>
                  </button>
                  <button
                    className="graph-tool-button danger"
                    aria-label={
                      node.id === node.treeId
                        ? "Delete hypertree"
                        : "Delete subtree"
                    }
                    disabled={busy || node.finishedAt !== undefined}
                    onClick={() => setDialog("delete")}
                  >
                    <Icon name="trash" size={22} />
                    <span className="graph-tool-tooltip" aria-hidden="true">
                      {node.id === node.treeId
                        ? "Delete hypertree"
                        : "Delete subtree"}
                    </span>
                  </button>
                </nav>
              )}

              <nav className="graph-tools" aria-label="Graph tools">
                <div
                  className="graph-tool-group"
                  role="group"
                  aria-label="Graph controls"
                >
                  <button
                    className="graph-tool-button"
                    aria-label={editing ? "Done editing" : "Edit graph"}
                    aria-pressed={editing}
                    onClick={() => setEditing((value) => !value)}
                  >
                    <Icon name={editing ? "check" : "pencil"} size={22} />
                    <span className="graph-tool-tooltip" aria-hidden="true">
                      {editing ? "Done editing" : "Edit graph"}
                    </span>
                  </button>
                  <button
                    className="graph-tool-button"
                    aria-label="Options"
                    onClick={() => setDialog("options")}
                  >
                    <Icon name="settings" size={22} />
                    <span className="graph-tool-tooltip" aria-hidden="true">
                      Options
                    </span>
                  </button>
                </div>
                <hr className="graph-tools-separator" />
                <div
                  className="vertex-creation-menu graph-tool-group"
                  role="group"
                  aria-label="Create a vertex"
                >
                  {VERTEX_KINDS.map(({ kind, label, icon }) => (
                    <button
                      key={kind}
                      className="graph-tool-button"
                      aria-label={`Create ${kind} vertex`}
                      disabled={busy}
                      onClick={() => {
                        setNewName("");
                        setLinkedTreeId("");
                        setNewVertex(defaultVertex(kind));
                        setNewParentId(
                          node.finishedAt === undefined ? selectedKey : tree.id,
                        );
                        setError("");
                        setDialog("child");
                      }}
                    >
                      <Icon name={icon} size={22} />
                      <span className="graph-tool-tooltip" aria-hidden="true">
                        {label}
                      </span>
                    </button>
                  ))}
                </div>
              </nav>
            </section>
          </div>
        ) : (
          <section className="empty-workspace">
            <Icon name="tree" size={64} />
            <h2>Every hypertree starts with one idea.</h2>
            <p>Give yours a name. You can find the vertices as you go.</p>
            <button
              className="primary-button"
              onClick={() => {
                setNewName("");
                setLinkedTreeId("");
                setDialog("tree");
              }}
            >
              Create your first hypertree <Icon name="plus" />
            </button>
          </section>
        )}
        <footer className="page-footer">
          {!practice && <TutorialButton />}
          <span>hyperforest</span>
        </footer>
        {focus && focusNode && (
          <FocusSession
            focus={focus}
            title={focusNode.title}
            color={nodeColor(focusNode)}
            busy={busy}
            error={error}
            minimized={focusMinimized}
            persistPreferences={!practice}
            onMinimize={() => setFocusMinimized(true)}
            onExpand={() => setFocusMinimized(false)}
            onPause={() => {
              void run({ type: "pause" });
            }}
            onResume={() => {
              void run({ type: "start", id: focus.nodeId });
            }}
            onFinish={() => {
              void run({ type: "finish", id: crypto.randomUUID() });
            }}
            onDiscard={() => {
              void run({ type: "discard" });
            }}
          />
        )}
        {dialog === "options" && tree && (
          <Dialog close={() => setDialog(null)} label="Graph options">
            <h2>Options</h2>
            <label>
              Selected vertex panel
              <select
                aria-label="Selected vertex panel"
                value={panelPosition ?? "auto"}
                onChange={(event) => {
                  const position =
                    event.target.value === "left"
                      ? "left"
                      : event.target.value === "top"
                        ? "top"
                        : null;
                  setPanelPosition(position);
                  if (!practice) {
                    try {
                      if (position === null)
                        localStorage.removeItem("hyperforest.panel-position");
                      else
                        localStorage.setItem(
                          "hyperforest.panel-position",
                          position,
                        );
                    } catch {
                      setError(
                        "Could not remember the panel position on this device.",
                      );
                    }
                  }
                }}
              >
                <option value="auto">Automatic (screen size)</option>
                <option value="top">Above the graph</option>
                <option value="left">Left of the graph</option>
              </select>
            </label>
            <div className="graph-options-controls">
              <button
                className="quiet-button pedantic-toggle"
                role="switch"
                aria-label="Snap to grid"
                aria-checked={view.grid}
                onClick={view.toggleGrid}
              >
                <span className="toggle-track" aria-hidden="true">
                  <i />
                </span>
                Snap to grid
              </button>
              <div className="option-info-control">
                <button
                  className="quiet-button pedantic-toggle"
                  role="switch"
                  aria-label="pedantic"
                  aria-checked={tree.pedantic ?? false}
                  aria-describedby="pedantic-definition"
                  disabled={busy}
                  onClick={() => {
                    void run({
                      type: "pedantic",
                      treeId: tree.id,
                      enabled: !tree.pedantic,
                    });
                  }}
                >
                  <span className="toggle-track" aria-hidden="true">
                    <i />
                  </span>
                  pedantic
                </button>
                <div
                  id="pedantic-definition"
                  role="tooltip"
                  className="option-info-popup"
                >
                  <p>
                    A hypertree is a hypergraph with a host tree in which each
                    hyperedge is the vertex set of a connected subtree. Each
                    graph here represents one hypertree; the collection of
                    separate hypertrees forms a hyperforest.
                  </p>
                  <p>
                    Here, each vertex color defines a hyperedge, including the
                    initially assigned colors. Pedantic requires the whole graph
                    to be connected, and all vertices with the same color to
                    form one connected subtree. New hypertrees have pedantic
                    disabled by default. Standalone thoughts and buckets are
                    excluded. Bucket membership groups vertices visually without
                    changing tree connections.
                  </p>
                </div>
              </div>
              <div className="option-info-control">
                <button
                  className="quiet-button pedantic-toggle finished-toggle"
                  role="switch"
                  aria-label="finished"
                  aria-describedby="finished-explanation"
                  aria-checked={tree.showFinished ?? false}
                  disabled={busy}
                  onClick={() => {
                    void run({
                      type: "showFinished",
                      treeId: tree.id,
                      enabled: !tree.showFinished,
                    });
                  }}
                >
                  <span className="toggle-track" aria-hidden="true">
                    <i />
                  </span>
                  finished
                </button>
                <div
                  id="finished-explanation"
                  role="tooltip"
                  className="option-info-popup"
                >
                  <p>
                    Show finished tasks as translucent ghosts in this graph.
                    Finishing hides and preserves a subtree, including its notes
                    and focus time, and frees its name for reuse. Ghosts cannot
                    be focused or rearranged.
                  </p>
                </div>
              </div>
            </div>
            <button className="primary-button" onClick={() => setDialog(null)}>
              Done
            </button>
          </Dialog>
        )}
        {dialog === "tabs" && (
          <Dialog close={() => setDialog(null)} label="Rearrange tabs">
            <h2>Rearrange tabs</h2>
            <div className="tab-order">
              {state.trees.map((item, index) => (
                <div key={item.id}>
                  <span>{item.title}</span>
                  <button
                    className="quiet-button"
                    disabled={busy || index === 0}
                    aria-label={`Move ${item.title} earlier`}
                    onClick={() => {
                      void run({
                        type: "reorderTree",
                        id: item.id,
                        direction: -1,
                      });
                    }}
                  >
                    ←
                  </button>
                  <button
                    className="quiet-button"
                    disabled={busy || index === state.trees.length - 1}
                    aria-label={`Move ${item.title} later`}
                    onClick={() => {
                      void run({
                        type: "reorderTree",
                        id: item.id,
                        direction: 1,
                      });
                    }}
                  >
                    →
                  </button>
                </div>
              ))}
            </div>
            <button className="primary-button" onClick={() => setDialog(null)}>
              Done
            </button>
          </Dialog>
        )}
        {(dialog === "tree" || dialog === "child") && (
          <Dialog
            close={() => setDialog(null)}
            initialFocus={
              dialog === "child" && newVertex.kind === "thought"
                ? newThoughtInput
                : newNameInput
            }
            className="creation-dialog"
            label={
              dialog === "tree"
                ? "Create hypertree"
                : `Create ${newVertex.kind} vertex`
            }
          >
            <div className="eyebrow">
              {dialog === "tree"
                ? "SOMETHING WORTH GROWING"
                : VERTEX_KINDS.find(
                    (item) => item.kind === newVertex.kind,
                  )?.label.toUpperCase()}
            </div>
            <h2>
              {dialog === "tree"
                ? "What are you working toward?"
                : `Create a ${newVertex.kind} vertex.`}
            </h2>
            <form
              onSubmit={(event) => {
                void create(event);
              }}
            >
              <label className="creation-name">
                {dialog === "tree"
                  ? "Hypertree name"
                  : newVertex.kind === "thought"
                    ? "Thought text"
                    : "Goal name"}
                {dialog === "child" && newVertex.kind === "thought" ? (
                  <textarea
                    ref={newThoughtInput}
                    autoFocus
                    required
                    maxLength={20000}
                    rows={7}
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                  />
                ) : (
                  <input
                    ref={newNameInput}
                    autoFocus
                    required
                    maxLength={100}
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    placeholder={
                      dialog === "tree"
                        ? "A project, a practice, a possibility…"
                        : undefined
                    }
                  />
                )}
              </label>
              {dialog === "child" &&
                newVertex.kind !== "thought" &&
                newVertex.kind !== "bucket" && (
                  <VertexFields
                    value={newVertex}
                    onChange={setNewVertex}
                    disabled={busy}
                  />
                )}
              {dialog === "child" &&
                newVertex.kind !== "thought" &&
                newVertex.kind !== "bucket" &&
                node && (
                  <div className="creation-links">
                    <label>
                      Parent vertex
                      <select
                        aria-label="Parent vertex"
                        value={newParentId}
                        disabled={busy}
                        onChange={(event) => {
                          setNewParentId(event.target.value);
                          setLinkedTreeId("");
                        }}
                      >
                        <option value="" disabled={tree?.pedantic}>
                          No parent (isolated)
                        </option>
                        {view.nodes
                          .filter((item) => item.finishedAt === undefined)
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.treeId !== tree?.id
                                ? `${state.trees.find((t) => t.id === item.treeId)?.title} / `
                                : ""}
                              {item.title}
                            </option>
                          ))}
                      </select>
                      {destination && destination.id !== tree?.id && (
                        <p>This child will be shared in {destination.title}.</p>
                      )}
                    </label>
                    <label>
                      Link another hypertree
                      <select
                        aria-label="Link another hypertree"
                        value={linkedTreeId}
                        onChange={(event) => {
                          setLinkedTreeId(event.target.value);
                          const previousLink = state.trees.find(
                            (item) => item.id === linkedTreeId,
                          );
                          const nextLink = state.trees.find(
                            (item) => item.id === event.target.value,
                          );
                          if (
                            !newName.trim() ||
                            newName === previousLink?.title
                          )
                            setNewName(nextLink?.title ?? "");
                        }}
                      >
                        <option value="">No hypertree link</option>
                        <optgroup label="Link another hypertree">
                          {state.trees
                            .filter(
                              (tree) =>
                                destination &&
                                canLinkTree(state, destination.id, tree.id),
                            )
                            .map((tree) => (
                              <option key={tree.id} value={tree.id}>
                                {tree.title}
                              </option>
                            ))}
                        </optgroup>
                      </select>
                      {linkedTreeId && (
                        <p>
                          Expand this link to see its children. Changes to
                          children are shared with the original hypertree. Its
                          total contributes to this vertex and its ancestors.
                        </p>
                      )}
                    </label>
                  </div>
                )}
              <button
                className="primary-button"
                type="submit"
                disabled={
                  busy ||
                  (dialog === "child" &&
                    newVertex.kind !== "thought" &&
                    newVertex.kind !== "bucket" &&
                    !newParentId &&
                    tree?.pedantic)
                }
              >
                {dialog === "tree" ? "Create hypertree" : "Create vertex"}
                <Icon name="plus" />
              </button>
            </form>
          </Dialog>
        )}
        {contextMenu && contextNode && (
          <VertexContextMenu
            title={contextNode.title}
            x={contextMenu.x}
            y={contextMenu.y}
            items={contextItems}
            choose={chooseContextAction}
            close={closeContextMenu}
          />
        )}
        {dialog === "habitHistory" && node?.vertex?.kind === "habit" && (
          <Dialog
            label="Change habit history"
            close={() => {
              setHabitHistoryDate(undefined);
              setDialog(null);
            }}
          >
            <HabitHistoryEditor
              key={`${node.id}-${habitHistoryDate ?? ""}`}
              node={node}
              busy={busy}
              {...(habitHistoryDate ? { initialDate: habitHistoryDate } : {})}
              run={run}
              close={() => {
                setHabitHistoryDate(undefined);
                setDialog(null);
              }}
            />
          </Dialog>
        )}
        {dialog === "vertex" && node && (
          <Dialog
            close={() => setDialog(null)}
            label="Vertex settings"
            className={
              vertexSettings.kind === "thought" ? "thought-editor" : ""
            }
          >
            <h2>{node.title}</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void run({
                  type: "configureVertex",
                  id: node.id,
                  vertex: vertexSettings,
                }).then((success) => {
                  if (success) setDialog(null);
                });
              }}
            >
              <VertexFields
                value={vertexSettings}
                onChange={setVertexSettings}
                disabled={busy || node.finishedAt !== undefined}
                lockHabitMode
              />
              <button
                className="primary-button"
                type="submit"
                disabled={busy || node.finishedAt !== undefined}
              >
                Save settings <Icon name="check" />
              </button>
            </form>
          </Dialog>
        )}
        {dialog === "color" && editing && node && (
          <Dialog close={() => setDialog(null)} label="Choose vertex color">
            <h2>Color “{node.title}”</h2>
            <button
              className="quiet-button pedantic-toggle"
              role="switch"
              aria-label="Multiple colors"
              aria-checked={node.multipleColors ?? false}
              disabled={busy}
              onClick={() => {
                void run({
                  type: "multipleColors",
                  id: node.id,
                  enabled: !node.multipleColors,
                });
              }}
            >
              <span className="toggle-track" aria-hidden="true">
                <i />
              </span>
              Multiple colors
            </button>
            {node.multipleColors && (
              <section className="selected-colors" aria-label="Selected colors">
                <p>
                  Select colors to add or remove them. Keep at least one color.
                  Turning off multiple colors keeps the first color.
                </p>
                <div>
                  {colors.map((selectedColor) => (
                    <button
                      key={selectedColor}
                      className="quiet-button"
                      aria-label={`Remove color ${selectedColor}`}
                      disabled={busy || colors.length === 1}
                      onClick={() => {
                        void run({
                          type: "colors",
                          id: node.id,
                          colors: colors.filter(
                            (item) => item !== selectedColor,
                          ),
                        });
                      }}
                    >
                      <span
                        className="selected-color-dot"
                        style={{ background: selectedColor }}
                      />
                      {selectedColor}
                      <Icon name="close" size={12} />
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section className="default-colors" aria-label="Default colors">
              <h3>Default colors</h3>
              <div>
                {DEFAULT_COLORS.map((swatch, index) => (
                  <button
                    key={swatch}
                    className="color-swatch"
                    aria-label={`Default color ${index + 1}`}
                    aria-pressed={colors.includes(swatch)}
                    title={swatch}
                    style={{
                      background: swatch,
                      borderColor: swatch,
                      color: "#101820",
                    }}
                    disabled={
                      busy ||
                      Boolean(
                        node.multipleColors &&
                        colors.length === 1 &&
                        colors.includes(swatch),
                      )
                    }
                    onClick={() => {
                      if (node.multipleColors)
                        void run({
                          type: "colors",
                          id: node.id,
                          colors: colors.includes(swatch)
                            ? colors.filter((item) => item !== swatch)
                            : [...colors, swatch],
                        });
                      else
                        void run({ type: "color", id: node.id, color: swatch });
                    }}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            </section>
            <div className="node-color-control">
              <label>
                Vertex color{" "}
                <input
                  aria-label="Vertex color"
                  type="color"
                  value={node.multipleColors ? customColor : color}
                  disabled={busy}
                  onChange={(event) => {
                    if (node.multipleColors) setCustomColor(event.target.value);
                    else
                      void run({
                        type: "color",
                        id: node.id,
                        color: event.target.value,
                      });
                  }}
                />
              </label>
              {node.multipleColors && (
                <button
                  className="quiet-button"
                  disabled={busy || colors.includes(customColor)}
                  onClick={() => {
                    void run({
                      type: "colors",
                      id: node.id,
                      colors: [...colors, customColor],
                    });
                  }}
                >
                  Add custom color
                </button>
              )}
              <button
                className="quiet-button pedantic-toggle"
                role="switch"
                aria-label="Fill interior"
                aria-checked={node.filled ?? false}
                disabled={busy}
                onClick={() => {
                  void run({ type: "fill", id: node.id, filled: !node.filled });
                }}
              >
                <span className="toggle-track" aria-hidden="true">
                  <i />
                </span>
                Fill interior
              </button>
            </div>
            <div className="dialog-actions">
              <button
                className="primary-button"
                onClick={() => setDialog(null)}
              >
                Done
              </button>
            </div>
          </Dialog>
        )}
        {dialog === "edit" && node && (
          <EditDialog
            state={state}
            node={node}
            editing={editing}
            close={() => setDialog(null)}
            run={run}
            openFile={
              workspace instanceof DesktopWorkspace
                ? async () => {
                    try {
                      await workspace.openNote(node.id);
                    } catch (reason: unknown) {
                      setError(String(reason));
                      throw reason;
                    }
                  }
                : undefined
            }
          />
        )}
        {dialog === "complete" && node && node.id !== node.treeId && (
          <Dialog close={() => setDialog(null)} label="Finish goal">
            <div className="eyebrow">ONE STEP COMPLETE</div>
            <h2>Finish “{node.title}”?</h2>
            <p>
              This hides and preserves the subtree rooted at this vertex,
              including its notes and time. Its name becomes available for
              reuse. Enable finished to see it as a ghost. Any active session in
              this subtree will be saved.
            </p>
            <div className="dialog-actions">
              <button className="quiet-button" onClick={() => setDialog(null)}>
                Keep working
              </button>
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => {
                  void run({
                    type: "complete",
                    id: node.id,
                    sessionId: crypto.randomUUID(),
                  }).then((success) => {
                    if (success) {
                      setDialog(null);
                      setSelected(displayNode?.parentId ?? tree?.id ?? null);
                    }
                  });
                }}
              >
                Finish goal <Icon name="finish" />
              </button>
            </div>
          </Dialog>
        )}
        {dialog === "delete" && node && (
          <Dialog
            close={() => setDialog(null)}
            label={
              node.id === node.treeId ? "Delete hypertree" : "Delete subtree"
            }
          >
            <div className="eyebrow">MAKE A LITTLE ROOM</div>
            <h2>Remove “{node.title}”?</h2>
            <p>
              {sharedTree && (
                <strong>
                  This also removes it from {sharedTree.title} and every linked
                  view.{" "}
                </strong>
              )}
              {node.linkedTreeId &&
                "The linked hypertree and its shared children will remain. "}
              {node.id === node.treeId
                ? "This removes the entire hypertree, including any disconnected subtrees when pedantic is off."
                : "This removes the subtree rooted at this vertex, including all descendants."}{" "}
              {node.vertex?.kind === "bucket" &&
                " Bucket contents are released; only tree descendants are removed."}{" "}
              Vertices removed:{" "}
              {node.id === node.treeId
                ? state.nodes.filter((item) => item.treeId === node.treeId)
                    .length
                : subtreeIds(state, node.id).size}
              . Saved sessions stay in history. Export a backup first to keep
              the notes.
            </p>
            <div className="dialog-actions">
              <button className="quiet-button" onClick={() => setDialog(null)}>
                Keep it
              </button>
              <button
                className="danger-button"
                disabled={busy}
                onClick={() => {
                  void run({ type: "delete", id: node.id }).then((success) => {
                    if (success) {
                      setDialog(null);
                      setSelected(tree?.id ?? null);
                    }
                  });
                }}
              >
                {node.id === node.treeId
                  ? "Remove hypertree"
                  : "Remove subtree"}
              </button>
            </div>
          </Dialog>
        )}
        {dialog === "clear" && (
          <Dialog close={() => setDialog(null)} label="Clear local data">
            <h2>Clear everything on this device?</h2>
            <p>
              {workspace instanceof DesktopWorkspace
                ? "This clears the current workspace in your data directory. Markdown files and recovery backups remain available for recovery."
                : "This permanently deletes all hypertrees, vertices, notes, saved sessions, and any active focus session from this browser."}{" "}
              Export a backup first if you want to keep your work.
            </p>
            <div className="dialog-actions">
              <button
                className="quiet-button"
                disabled={busy}
                onClick={() => setDialog(null)}
              >
                Cancel
              </button>
              <button
                className="danger-button"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  suppressNextAchievementToast.current = true;
                  void transact(() => workspace.clear())
                    .then(() => {
                      setTreeId("");
                      setSelected(null);
                      setEditing(false);
                      setError("");
                      setDialog(null);
                    })
                    .catch((exception: unknown) => {
                      setError(
                        exception instanceof Error
                          ? exception.message
                          : "Could not clear local data.",
                      );
                    })
                    .finally(() => setBusy(false));
                }}
              >
                Delete all local data
              </button>
            </div>
          </Dialog>
        )}
        {dialog === "import" && pendingImport && (
          <Dialog
            label="Import backup"
            close={() => {
              if (!busy) {
                setPendingImport(null);
                setDialog(null);
              }
            }}
          >
            <h2>Replace this workspace?</h2>
            <p>
              The backup contains {pendingImport.trees.length} hypertrees,{" "}
              {pendingImport.nodes.length} vertices with notes, and{" "}
              {pendingImport.sessions.length} saved sessions.
            </p>
            <p>
              Import replaces the current workspace. Export it first if you want
              to keep a copy.
            </p>
            <div className="dialog-actions">
              <button
                className="quiet-button"
                disabled={busy}
                onClick={() => {
                  setPendingImport(null);
                  setDialog(null);
                }}
              >
                Cancel
              </button>
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => {
                  void replaceFromBackup();
                }}
              >
                Replace workspace
              </button>
            </div>
          </Dialog>
        )}
        {(dialog === "history" || dialog === "vertexHistory") && (
          <Dialog
            close={() => setDialog(null)}
            label="Session history"
            className="history-dialog"
          >
            <SessionHistory
              scoped={dialog === "vertexHistory"}
              persistPreferences={!practice && dialog === "history"}
              state={state}
              busy={busy}
              selectedNodeId={node?.id}
              run={run}
            />
          </Dialog>
        )}
        {dialog === "achievements" && displayedAchievementEvaluation && (
          <AchievementsDialog
            evaluation={displayedAchievementEvaluation}
            prefs={achievementPrefs}
            onChangePrefs={updateAchievementPrefs}
            focusedAchievementIds={focusedAchievementIds}
            close={() => setDialog(null)}
          />
        )}
        {!practice && (
          <AchievementToast
            queue={toastQueue}
            paused={focus !== null && !focusMinimized}
            aboveDock={focus !== null && focusMinimized}
            soundEnabled={achievementPrefs.sound}
            onShift={shiftToast}
            onInspect={(ids) => {
              setFocusedAchievementIds(ids);
              setDialog("achievements");
            }}
          />
        )}
        {error && !dialog && !running && (
          <div className="toast" role="alert">
            <span>{error}</span>
            <button
              className="icon-button"
              aria-label="Dismiss error"
              onClick={() => setError("")}
            >
              <Icon name="close" />
            </button>
          </div>
        )}
      </main>
    </ErrorContext.Provider>
  );
}
export function Recovery({ error }: { error: unknown }) {
  return (
    <main className="empty-workspace">
      <Icon name="tree" size={48} />
      <h1>Let’s keep your work safe.</h1>
      <p>
        The saved workspace could not be opened. It has not been overwritten.
      </p>
      <pre>{error instanceof Error ? error.message : String(error)}</pre>
      {host === "android" ? (
        <button className="primary-button" onClick={() => location.reload()}>
          Try again
        </button>
      ) : (
        <>
          <button
            className="primary-button"
            onClick={() =>
              download(
                "hyperforest-recovery.json",
                localStorage.getItem(STORAGE_KEY) ?? "",
              )
            }
          >
            Download stored data
          </button>
          <button
            className="quiet-button"
            onClick={() => {
              if (
                confirm("Reset local storage? Download your stored data first.")
              ) {
                localStorage.removeItem(STORAGE_KEY);
                location.reload();
              }
            }}
          >
            Reset this workspace
          </button>
        </>
      )}
    </main>
  );
}
