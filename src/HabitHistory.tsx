import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { habitMonthDayBoundaries, localDay } from "./calendar";
import { habitPeriods } from "./domainClient";
import {
  buildHabitDayMaps,
  computeHabitMomentum,
  summarizeHabitDay,
  type HabitVertex,
} from "./habitMomentum";
import { Icon } from "./icons";
import type { State } from "./model";
import {
  currentLocalTimeMinutes,
  formatHabitTarget,
  formatHabitTime,
  parseHabitTime,
} from "./vertices";

const HABIT_LEGEND_ITEMS = [
  { label: "Waiting / rest", className: "legend-empty" },
  { label: "Started", className: "legend-partial" },
  { label: "Goal met", className: "legend-met" },
  { label: "Exceeded", className: "legend-exceeded" },
] as const;

export function HabitHistory({
  state,
  nodeId,
  nodeTitle,
  vertex,
  open: controlledOpen,
  onOpenChange,
  onQuickRecord,
  onQuickRecordValue,
  onConfigure,
  busy,
  finished,
  changeHistory,
}: {
  state: State;
  nodeId: string;
  nodeTitle?: string;
  vertex: HabitVertex;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onQuickRecord?: () => void;
  onQuickRecordValue?: (value: number) => Promise<boolean>;
  onConfigure?: () => void;
  busy?: boolean;
  finished?: boolean;
  changeHistory?: (date?: string) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpen = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setUncontrolledOpen(next);
  };
  const [quickValue, setQuickValue] = useState(() =>
    vertex.measure?.valueKind === "timeOfDay"
      ? formatHabitTime(currentLocalTimeMinutes(Date.now()))
      : "",
  );
  const [quickError, setQuickError] = useState("");

  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [isOpen]);

  const measure = vertex.measure;
  const { counts, dayValues } = useMemo(
    () => buildHabitDayMaps(vertex),
    [vertex],
  );
  const momentum = useMemo(() => computeHabitMomentum(vertex), [vertex]);

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const now = new Date();
  const todayIso = localDay(now.getTime());
  const isCurrentMonth =
    year === now.getFullYear() && monthIndex === now.getMonth();

  const boundaries = useMemo(
    () => habitMonthDayBoundaries(year, monthIndex),
    [year, monthIndex],
  );
  const statuses = useMemo(
    () => (measure ? habitPeriods(state, nodeId, boundaries) : []),
    [measure, state, nodeId, boundaries],
  );

  const offset = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const monthDays = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, index) => {
        const date = new Date(year, monthIndex, index + 1, 12, 0, 0, 0);
        return summarizeHabitDay({
          vertex,
          date,
          todayIso,
          counts,
          dayValues,
          periodStatus: statuses[index],
        });
      }),
    [
      daysInMonth,
      year,
      monthIndex,
      vertex,
      todayIso,
      counts,
      dayValues,
      statuses,
    ],
  );

  const monthStats = useMemo(() => {
    let met = 0;
    let scheduled = 0;
    for (const day of monthDays) {
      if (day.iso > todayIso) continue;
      if (day.tier === "met" || day.tier === "exceeded") {
        met += 1;
        scheduled += 1;
      } else if (day.scheduled) {
        scheduled += 1;
      }
    }
    return {
      met,
      scheduled,
      percent: scheduled > 0 ? Math.round((met / scheduled) * 100) : 0,
    };
  }, [monthDays, todayIso]);

  const modal = isOpen
    ? createPortal(
        <div
          className="habit-calendar-backdrop"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) {
              setOpen(false);
              triggerRef.current?.focus();
            }
          }}
        >
          <section
            ref={modalRef}
            className="habit-calendar habit-calendar-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Habit history calendar"
          >
            <header className="habit-calendar-top">
              <div className="habit-calendar-title-group">
                <div className="habit-calendar-title-row">
                  <Icon name="habit" size={18} />
                  <h3>
                    {nodeTitle
                      ? `${nodeTitle} · Habit calendar`
                      : "Habit calendar"}
                  </h3>
                </div>
                <p className="habit-calendar-encouragement">
                  {momentum.encouragement}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close habit calendar"
                title="Close"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <Icon name="close" size={16} />
              </button>
            </header>

            <dl className="habit-momentum-stats" aria-label="Habit momentum">
              <div className={momentum.currentStreak > 0 ? "stat-active" : ""}>
                <dt>
                  <Icon name="flame" size={13} /> Streak
                </dt>
                <dd>
                  {momentum.currentStreak}{" "}
                  <span>{momentum.currentStreak === 1 ? "day" : "days"}</span>
                </dd>
              </div>
              <div>
                <dt>14-day rhythm</dt>
                <dd>
                  {momentum.recentPercent}%{" "}
                  <span>
                    ({momentum.recentMet}/{momentum.recentScheduled})
                  </span>
                </dd>
              </div>
              <div>
                <dt>This month</dt>
                <dd>
                  {monthStats.met}{" "}
                  <span>
                    / {monthStats.scheduled}{" "}
                    {monthStats.scheduled > 0 ? `(${monthStats.percent}%)` : ""}
                  </span>
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="star" size={13} /> Best streak
                </dt>
                <dd>
                  {momentum.bestStreak}{" "}
                  <span>{momentum.bestStreak === 1 ? "day" : "days"}</span>
                </dd>
              </div>
            </dl>

            <div className="habit-calendar-heading">
              <div className="habit-calendar-nav">
                <button
                  type="button"
                  className="quiet-button"
                  aria-label="Previous habit month"
                  onClick={() => setMonth(new Date(year, monthIndex - 1, 1))}
                >
                  ←
                </button>
                <strong aria-live="polite">
                  {month.toLocaleDateString(undefined, {
                    month: "long",
                    year: "numeric",
                  })}
                </strong>
                <button
                  type="button"
                  className="quiet-button"
                  aria-label="Next habit month"
                  onClick={() => setMonth(new Date(year, monthIndex + 1, 1))}
                >
                  →
                </button>
              </div>
              {!isCurrentMonth && (
                <button
                  type="button"
                  className="quiet-button"
                  onClick={() =>
                    setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
                  }
                >
                  Today
                </button>
              )}
            </div>

            <div className="habit-calendar-weekdays" aria-hidden="true">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>

            <div className="habit-days habit-calendar-grid">
              {Array.from({ length: offset }, (_, index) => (
                <div
                  key={`blank-${index}`}
                  className="habit-calendar-blank"
                  aria-hidden="true"
                />
              ))}
              {monthDays.map((day, index) => {
                const canEditDay =
                  Boolean(changeHistory) && !finished && day.iso <= todayIso;
                const classes = [
                  "habit-day",
                  `tier-${day.tier}`,
                  day.completedClass ? "completed" : "",
                  day.tier === "missed" ? "missed" : "",
                  day.tier === "off" ? "off-day" : "",
                  day.isToday ? "today" : "",
                  canEditDay ? "editable" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                const openDayEditor = () => {
                  if (!canEditDay || !changeHistory) return;
                  setOpen(false);
                  changeHistory(day.iso);
                };
                return (
                  <div
                    key={day.iso}
                    className={classes}
                    aria-label={day.ariaLabel}
                    title={
                      canEditDay
                        ? `${day.ariaLabel} — click to edit`
                        : day.ariaLabel
                    }
                    tabIndex={0}
                    onClick={canEditDay ? openDayEditor : undefined}
                    onKeyDown={
                      canEditDay
                        ? (event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              openDayEditor();
                            }
                          }
                        : undefined
                    }
                  >
                    <span className="habit-day-value" aria-hidden="true">
                      {day.displayText}
                    </span>
                    <span className="habit-day-num" aria-hidden="true">
                      {index + 1}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="habit-calendar-footer">
              <div
                className="habit-calendar-legend"
                aria-label="Habit color scale"
              >
                {HABIT_LEGEND_ITEMS.map((item) => (
                  <span key={item.label} className="habit-legend-item">
                    <i className={item.className} />
                    {item.label}
                  </span>
                ))}
                {measure && (
                  <span className="habit-legend-target">
                    Target: {formatHabitTarget(measure)}
                  </span>
                )}
              </div>
              <div className="habit-calendar-actions">
                {!measure && !finished && onQuickRecord && (
                  <button
                    type="button"
                    className="primary-button habit-quick-log"
                    disabled={busy}
                    onClick={onQuickRecord}
                  >
                    <Icon name="plus" size={14} /> Log today
                  </button>
                )}
                {measure && !finished && onQuickRecordValue && (
                  <form
                    className="habit-calendar-value-log"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const parsed =
                        measure.valueKind === "timeOfDay"
                          ? parseHabitTime(quickValue)
                          : quickValue.trim() === ""
                            ? null
                            : Number(quickValue);
                      if (
                        parsed === null ||
                        !Number.isFinite(parsed) ||
                        parsed < 0
                      ) {
                        setQuickError(
                          measure.valueKind === "timeOfDay"
                            ? "Enter a valid time (HH:MM)."
                            : "Enter a nonnegative number.",
                        );
                        return;
                      }
                      setQuickError("");
                      void onQuickRecordValue(parsed).then((ok) => {
                        if (ok && measure.valueKind === "number")
                          setQuickValue("");
                      });
                    }}
                  >
                    {measure.valueKind === "timeOfDay" ? (
                      <input
                        type="time"
                        className="habit-value-input"
                        aria-label="Log today's time"
                        disabled={busy}
                        value={quickValue}
                        onChange={(event) => setQuickValue(event.target.value)}
                        required
                      />
                    ) : (
                      <input
                        type="number"
                        className="habit-value-input"
                        aria-label="Log today's value"
                        min={0}
                        max={1000000000}
                        step="any"
                        placeholder={measure.unit || "Value"}
                        disabled={busy}
                        value={quickValue}
                        onChange={(event) => setQuickValue(event.target.value)}
                        required
                      />
                    )}
                    <button
                      type="submit"
                      className="primary-button habit-quick-log"
                      disabled={busy}
                    >
                      <Icon name="plus" size={14} /> Log today
                    </button>
                  </form>
                )}
                {measure && !finished && onConfigure && (
                  <button
                    type="button"
                    className="quiet-button"
                    disabled={busy}
                    onClick={() => {
                      setOpen(false);
                      onConfigure();
                    }}
                  >
                    <Icon name="settings" size={14} />
                    Edit target
                  </button>
                )}
                {changeHistory && (
                  <button
                    type="button"
                    className="quiet-button"
                    onClick={() => {
                      setOpen(false);
                      changeHistory();
                    }}
                  >
                    <Icon name="pencil" size={14} />
                    Change history
                  </button>
                )}
              </div>
            </div>
            {quickError && (
              <p className="inline-error" role="alert">
                {quickError}
              </p>
            )}
          </section>
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="habit-history">
      <button
        ref={triggerRef}
        type="button"
        className="icon-button hover-label-button"
        aria-label="Habit history"
        aria-expanded={isOpen}
        title="History"
        onClick={() => setOpen(!isOpen)}
      >
        <Icon name="calendar" size={16} />
        <span className="hover-label" aria-hidden="true">
          History
        </span>
      </button>
      {modal}
    </div>
  );
}
