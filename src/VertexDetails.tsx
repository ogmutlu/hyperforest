import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { loadAchievementPrefs } from "./achievementPrefs";
import { playHabitGoalChime, playHabitStepChime } from "./achievementSound";
import { DeadlineTimer, HabitProgress } from "./Clock";
import { desktopEnabled } from "./desktop";
import { computeHabitMomentum, willMeetTodayGoal } from "./habitMomentum";
import type { Action, GoalNode, State } from "./model";
import { Icon } from "./icons";
import {
  currentLocalTimeMinutes,
  formatHabitLifetimeText,
  formatHabitTime,
  isWebsite,
  parseHabitTime,
} from "./vertices";
import { HabitHistory } from "./HabitHistory";
import { ReadingProgress } from "./ReadingProgress";

export function VertexDetails({
  state,
  node,
  busy,
  editing,
  configure,
  changeHistory,
  run,
}: {
  state: State;
  node: GoalNode;
  busy: boolean;
  editing: boolean;
  configure: () => void;
  changeHistory: (date?: string) => void;
  run: (action: Action) => Promise<boolean>;
}) {
  const [error, setError] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pulseKind, setPulseKind] = useState<"step" | "goal" | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [habitInput, setHabitInput] = useState(() =>
    node.vertex?.kind === "habit" &&
    node.vertex.measure?.valueKind === "timeOfDay"
      ? formatHabitTime(currentLocalTimeMinutes(Date.now()))
      : "",
  );
  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) clearTimeout(pulseTimerRef.current);
    };
  }, []);
  const vertex = node.vertex;
  const habitVertex = vertex?.kind === "habit" ? vertex : null;
  const habitMomentum = useMemo(
    () => (habitVertex ? computeHabitMomentum(habitVertex) : null),
    [habitVertex],
  );
  if (!vertex || vertex.kind === "vanilla") return null;
  const finished = node.finishedAt !== undefined;

  const triggerHabitFeedback = (meetsGoal: boolean, stepIndex: number) => {
    if (loadAchievementPrefs().sound) {
      if (meetsGoal) playHabitGoalChime();
      else playHabitStepChime(stepIndex);
    }
    setPulseKind(null);
    if (pulseTimerRef.current !== null) clearTimeout(pulseTimerRef.current);
    requestAnimationFrame(() => {
      setPulseKind(meetsGoal ? "goal" : "step");
      pulseTimerRef.current = setTimeout(() => {
        setPulseKind(null);
        pulseTimerRef.current = null;
      }, 700);
    });
  };

  const recordHabitRepetition = () => {
    if (!habitVertex) return;
    const { meetsGoal, stepIndex } = willMeetTodayGoal(habitVertex);
    void run({ type: "recordHabit", id: node.id }).then((ok) => {
      if (ok) triggerHabitFeedback(meetsGoal, stepIndex);
    });
  };

  const recordHabitValue = async (parsed: number): Promise<boolean> => {
    if (!habitVertex) return false;
    const { meetsGoal, stepIndex } = willMeetTodayGoal(habitVertex, parsed);
    const ok = await run({
      type: "recordHabit",
      id: node.id,
      value: parsed,
    });
    if (ok) triggerHabitFeedback(meetsGoal, stepIndex);
    return ok;
  };
  return (
    <div className={`vertex-details vertex-details-${vertex.kind}`}>
      <Icon name={vertex.kind} size={18} />
      {vertex.kind === "bucket" && (
        <span>
          Drop vertices into this bucket. Drag its border to move the group;
          drag a vertex out to release it.
        </span>
      )}
      {vertex.kind === "thought" && (
        <button className="quiet-button" disabled={busy} onClick={configure}>
          <Icon name="pencil" size={14} />{" "}
          {finished ? "View thought" : "Edit thought"}
        </button>
      )}
      {vertex.kind === "deadline" && (
        <>
          <time
            className="deadline-countdown"
            aria-label="Deadline countdown"
            dateTime={new Date(vertex.deadlineAt).toISOString()}
          >
            <DeadlineTimer deadlineAt={vertex.deadlineAt} />
          </time>
          <span className="vertex-detail-muted">
            Due {new Date(vertex.deadlineAt).toLocaleString()}
          </span>
        </>
      )}
      {vertex.kind === "reading" && (
        <>
          <span className="reading-resource" title={vertex.resource}>
            {vertex.resource || "No attachment yet"}
          </span>
          {vertex.resource &&
            (desktopEnabled ? (
              <button
                className="quiet-button"
                disabled={busy}
                onClick={() => {
                  void invoke("desktop_open_resource", {
                    resource: vertex.resource,
                  })
                    .then(() => setError(""))
                    .catch((reason: unknown) => setError(String(reason)));
                }}
              >
                Open attachment <Icon name="external" size={14} />
              </button>
            ) : isWebsite(vertex.resource) ? (
              <a
                className="quiet-button"
                href={vertex.resource}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open website <Icon name="external" size={14} />
              </a>
            ) : (
              <span className="vertex-detail-muted">
                Open this file from the desktop app.
              </span>
            ))}
          {editing && !finished && (
            <button
              className="quiet-button vertex-configure"
              disabled={busy}
              onClick={configure}
            >
              <Icon name="pencil" size={14} /> Edit attachment
            </button>
          )}
          <ReadingProgress node={node} vertex={vertex} busy={busy} run={run} />
        </>
      )}
      {vertex.kind === "habit" && (
        <>
          <span
            className={`habit-progress${pulseKind ? ` habit-pulse-${pulseKind}` : ""}`}
            aria-label="Habit progress"
          >
            <HabitProgress vertex={vertex} state={state} nodeId={node.id} />
          </span>
          <span className="vertex-detail-muted">
            {formatHabitLifetimeText(vertex)}
          </span>
          {habitMomentum && (
            <button
              type="button"
              className={`habit-week-strip${pulseKind ? ` habit-pulse-${pulseKind}` : ""}`}
              aria-label={`Last 7 days (${habitMomentum.recentMet} of ${habitMomentum.recentScheduled} recent days). Open habit calendar`}
              title={habitMomentum.encouragement}
              onClick={() => setCalendarOpen(true)}
            >
              {habitMomentum.currentStreak > 0 && (
                <span className="habit-streak-pill" aria-hidden="true">
                  <Icon name="flame" size={12} />
                  {habitMomentum.currentStreak}d
                </span>
              )}
              <span className="habit-week-dots" aria-hidden="true">
                {habitMomentum.last7Days.map((day) => (
                  <span
                    key={day.iso}
                    className={`habit-week-dot tier-${day.tier}${day.isToday ? " today" : ""}`}
                    title={day.ariaLabel}
                  >
                    {day.shortWeekday[0]}
                  </span>
                ))}
              </span>
            </button>
          )}
          <div
            className="habit-actions"
            role="group"
            aria-label="Habit actions"
          >
            {vertex.measure ? (
              <form
                className="habit-value-log"
                onSubmit={(event) => {
                  event.preventDefault();
                  const m = vertex.measure!;
                  const parsed =
                    m.valueKind === "timeOfDay"
                      ? parseHabitTime(habitInput)
                      : habitInput.trim() === ""
                        ? null
                        : Number(habitInput);
                  if (
                    parsed === null ||
                    !Number.isFinite(parsed) ||
                    parsed < 0
                  ) {
                    setError(
                      m.valueKind === "timeOfDay"
                        ? "Enter a valid time (HH:MM)."
                        : "Enter a nonnegative number.",
                    );
                    return;
                  }
                  setError("");
                  void recordHabitValue(parsed).then((ok) => {
                    if (ok && m.valueKind === "number") setHabitInput("");
                  });
                }}
              >
                {vertex.measure.valueKind === "timeOfDay" ? (
                  <input
                    type="time"
                    className="habit-value-input"
                    aria-label="Habit time value"
                    disabled={busy || finished}
                    value={habitInput}
                    onChange={(event) => setHabitInput(event.target.value)}
                    required
                  />
                ) : (
                  <input
                    type="number"
                    className="habit-value-input"
                    aria-label="Habit value"
                    min={0}
                    max={1000000000}
                    step="any"
                    placeholder={vertex.measure.unit || "Value"}
                    disabled={busy || finished}
                    value={habitInput}
                    onChange={(event) => setHabitInput(event.target.value)}
                    required
                  />
                )}
                <button
                  type="submit"
                  className={`icon-button hover-label-button habit-record-btn${pulseKind ? ` habit-pulse-${pulseKind}` : ""}`}
                  aria-label="Record value"
                  title="Record value"
                  disabled={busy || finished}
                >
                  <Icon name="plus" size={16} />
                  <span className="hover-label" aria-hidden="true">
                    Record value
                  </span>
                </button>
              </form>
            ) : (
              <button
                className={`icon-button hover-label-button habit-record-btn${pulseKind ? ` habit-pulse-${pulseKind}` : ""}`}
                aria-label="Record repetition"
                title="Record repetition"
                disabled={busy || finished}
                onClick={recordHabitRepetition}
              >
                <Icon name="plus" size={16} />
                <span className="hover-label" aria-hidden="true">
                  Record repetition
                </span>
              </button>
            )}
            <button
              className="icon-button"
              aria-label="Undo last repetition"
              title={
                vertex.measure ? "Undo last entry" : "Undo last repetition"
              }
              disabled={
                busy ||
                finished ||
                (vertex.measure
                  ? !(vertex.entries?.length ?? 0)
                  : !vertex.completions.length)
              }
              onClick={() => {
                void run({ type: "recordHabit", id: node.id, undo: true });
              }}
            >
              <Icon name="undo" size={16} />
            </button>
            <HabitHistory
              state={state}
              nodeId={node.id}
              nodeTitle={node.title}
              vertex={vertex}
              open={calendarOpen}
              onOpenChange={setCalendarOpen}
              onQuickRecord={recordHabitRepetition}
              onQuickRecordValue={recordHabitValue}
              onConfigure={configure}
              busy={busy}
              finished={finished}
              {...(!finished ? { changeHistory } : {})}
            />
            <button
              className="icon-button hover-label-button"
              aria-label="Change habit history"
              title="Change habit history"
              disabled={busy || finished}
              onClick={() => changeHistory()}
            >
              <Icon name="pencil" size={16} />
              <span className="hover-label" aria-hidden="true">
                Change history
              </span>
            </button>
          </div>
        </>
      )}
      {!finished &&
        (vertex.kind === "deadline" ||
          (vertex.kind === "habit" &&
            (editing || Boolean(vertex.measure)))) && (
          <button
            className="quiet-button vertex-configure"
            disabled={busy}
            onClick={configure}
          >
            <Icon name="pencil" size={14} />{" "}
            {vertex.kind === "deadline"
              ? "Change deadline"
              : vertex.measure
                ? "Edit target"
                : "Edit frequency"}
          </button>
        )}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
