/** ADHD-friendly habit momentum, streak, and day-tier calculations. */
import { localDay } from "./calendar";
import type { HabitMeasure, HabitPeriodStatus, Vertex } from "./model";
import {
  formatHabitNumber,
  formatHabitTarget,
  formatHabitTime,
  formatHabitValue,
  isHabitScheduledOn,
} from "./vertices";

export type HabitVertex = Extract<Vertex, { kind: "habit" }>;

export type HabitDayTier =
  "exceeded" | "met" | "partial" | "missed" | "off" | "empty" | "future";

export interface HabitDaySummary {
  iso: string;
  date: Date;
  shortWeekday: string;
  tier: HabitDayTier;
  isToday: boolean;
  scheduled: boolean;
  /** Short badge text shown inside a calendar cell, e.g. "✓", "3×", "1/3", "45m". */
  displayText: string;
  /** Full accessible label for screen readers and hover tooltips. */
  ariaLabel: string;
  /** Whether the day counts as having recorded activity (for `.habit-day.completed`). */
  completedClass: boolean;
}

export interface HabitMomentum {
  currentStreak: number;
  bestStreak: number;
  todayTier: HabitDayTier;
  todayScheduled: boolean;
  recentMet: number;
  recentScheduled: number;
  recentPercent: number;
  last7Days: HabitDaySummary[];
  encouragement: string;
}

function dayStart(year: number, month: number, day: number): Date {
  return new Date(year, month, day, 12, 0, 0, 0);
}

function shiftDay(base: Date, deltaDays: number): Date {
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + deltaDays,
    12,
    0,
    0,
    0,
  );
}

function shortWeekdayLabel(date: Date): string {
  return ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][date.getDay()] ?? "";
}

/** Daily target count for repetition habits (1 for non-daily intervals). */
export function dailyRepTarget(vertex: HabitVertex): number {
  if (vertex.interval === "day" || vertex.interval === "custom") {
    return Math.max(1, vertex.frequency);
  }
  return 1;
}

/** Evaluate whether a single day's measured entries meet the habit target. */
export function evaluateMeasuredDay(
  measure: HabitMeasure,
  values: number[],
): { tier: HabitDayTier; total: number } {
  if (values.length === 0) return { tier: "empty", total: 0 };
  const total = values.reduce((sum, v) => sum + v, 0);
  const aggregate = measure.aggregate ?? "sum";

  if (measure.valueKind === "timeOfDay" || aggregate === "perEntry") {
    const qualifying = values.filter((v) =>
      measure.bound === "atLeast" ? v >= measure.target : v <= measure.target,
    ).length;
    if (qualifying > 0) {
      return {
        tier: qualifying > 1 ? "exceeded" : "met",
        total,
      };
    }
    return { tier: "missed", total };
  }

  // Numeric sum aggregate
  if (measure.bound === "atLeast") {
    if (total >= measure.target) {
      return {
        tier:
          measure.target > 0 && total >= measure.target * 1.25
            ? "exceeded"
            : "met",
        total,
      };
    }
    return { tier: "partial", total };
  }

  // Numeric atMost aggregate
  return {
    tier: total <= measure.target ? "met" : "missed",
    total,
  };
}

function compactMeasuredText(
  measure: HabitMeasure,
  values: number[],
  total: number,
): string {
  if (values.length === 0) return "—";
  if (measure.valueKind === "timeOfDay") {
    return formatHabitTime(values[values.length - 1]!);
  }
  if ((measure.aggregate ?? "sum") === "sum") {
    return formatHabitNumber(total);
  }
  return formatHabitNumber(values[values.length - 1]!);
}

/** Build a rich day summary for a calendar tile or 7-day strip tile. */
export function summarizeHabitDay({
  vertex,
  date,
  todayIso,
  counts,
  dayValues,
  periodStatus,
}: {
  vertex: HabitVertex;
  date: Date;
  todayIso: string;
  counts: Map<string, number>;
  dayValues: Map<string, number[]>;
  periodStatus?: HabitPeriodStatus | undefined;
}): HabitDaySummary {
  const iso = localDay(date.getTime());
  const isToday = iso === todayIso;
  const isFuture = iso > todayIso;
  const scheduled = isHabitScheduledOn(vertex, date.getTime());
  const dateText = date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const measure = vertex.measure;

  if (!measure) {
    const count = counts.get(iso) ?? 0;
    const target = dailyRepTarget(vertex);
    const label = `${dateText}: ${count} repetition${count === 1 ? "" : "s"}${!scheduled ? " (rest day)" : ""}`;
    let tier: HabitDayTier;
    let displayText: string;

    if (count > 0) {
      if (count > target) {
        tier = "exceeded";
        displayText = `${count}×`;
      } else if (count >= target) {
        tier = "met";
        displayText = target === 1 ? "✓" : `${count}/${target}`;
      } else {
        tier = "partial";
        displayText = `${count}/${target}`;
      }
    } else if (isFuture) {
      tier = scheduled ? "future" : "off";
      displayText = scheduled ? "·" : "Rest";
    } else if (!scheduled) {
      tier = "off";
      displayText = "Rest";
    } else {
      tier = "empty";
      displayText = isToday ? "Go" : "—";
    }

    return {
      iso,
      date,
      shortWeekday: shortWeekdayLabel(date),
      tier,
      isToday,
      scheduled,
      displayText,
      ariaLabel: label,
      completedClass: count > 0,
    };
  }

  const values = dayValues.get(iso) ?? [];
  const evaluated = evaluateMeasuredDay(measure, values);
  let tier: HabitDayTier;
  if (periodStatus?.state === "met") {
    tier = evaluated.tier === "exceeded" ? "exceeded" : "met";
  } else if (periodStatus?.state === "missed") {
    tier = evaluated.tier === "partial" ? "partial" : "missed";
  } else if (values.length > 0) {
    tier = evaluated.tier;
  } else if (isFuture) {
    tier = scheduled ? "future" : "off";
  } else if (!scheduled) {
    tier = "off";
  } else {
    tier = "empty";
  }

  const total = periodStatus?.totalValue ?? evaluated.total;
  const displayText =
    values.length > 0
      ? compactMeasuredText(measure, values, total)
      : tier === "off"
        ? "Rest"
        : isToday
          ? "Go"
          : isFuture
            ? "·"
            : "—";

  const summary =
    values.length === 0
      ? scheduled
        ? "not recorded"
        : "rest day"
      : measure.valueKind === "timeOfDay"
        ? values.map(formatHabitTime).join(", ")
        : (measure.aggregate ?? "sum") === "sum"
          ? formatHabitValue(measure, total)
          : values.map((v) => formatHabitValue(measure, v)).join(", ");

  const label = `${dateText}: ${summary} (target ${formatHabitTarget(measure)})`;

  return {
    iso,
    date,
    shortWeekday: shortWeekdayLabel(date),
    tier,
    isToday,
    scheduled,
    displayText,
    ariaLabel: label,
    completedClass:
      periodStatus !== undefined
        ? periodStatus.state === "met"
        : tier === "met" || tier === "exceeded",
  };
}

/** Build lookup maps for a habit's completions or entries keyed by local ISO day (YYYY-MM-DD). */
export function buildHabitDayMaps(vertex: HabitVertex): {
  counts: Map<string, number>;
  dayValues: Map<string, number[]>;
} {
  const counts = new Map<string, number>();
  const dayValues = new Map<string, number[]>();
  if (!vertex.measure) {
    for (const at of vertex.completions) {
      const key = localDay(at);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  } else {
    for (const entry of vertex.entries ?? []) {
      const key = localDay(entry.at);
      const list = dayValues.get(key) ?? [];
      list.push(entry.value);
      dayValues.set(key, list);
    }
  }
  return { counts, dayValues };
}

function isDayMet(
  vertex: HabitVertex,
  iso: string,
  counts: Map<string, number>,
  dayValues: Map<string, number[]>,
): boolean {
  if (!vertex.measure) {
    return (counts.get(iso) ?? 0) >= dailyRepTarget(vertex);
  }
  const values = dayValues.get(iso) ?? [];
  const { tier } = evaluateMeasuredDay(vertex.measure, values);
  return tier === "met" || tier === "exceeded";
}

/** Compute ADHD-friendly streaks, 14-day rhythm, and the inline 7-day strip. */
export function computeHabitMomentum(
  vertex: HabitVertex,
  now = Date.now(),
): HabitMomentum {
  const { counts, dayValues } = buildHabitDayMaps(vertex);
  const nowDate = new Date(now);
  const today = dayStart(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  );
  const todayIso = localDay(today.getTime());

  // 7-day strip ending today
  const last7Days: HabitDaySummary[] = [];
  for (let delta = -6; delta <= 0; delta += 1) {
    const date = shiftDay(today, delta);
    last7Days.push(
      summarizeHabitDay({ vertex, date, todayIso, counts, dayValues }),
    );
  }
  const todaySummary = last7Days[last7Days.length - 1]!;

  // 14-day rhythm (forgiving momentum metric)
  let recentMet = 0;
  let recentScheduled = 0;
  for (let delta = -13; delta <= 0; delta += 1) {
    const date = shiftDay(today, delta);
    const iso = localDay(date.getTime());
    const scheduled = isHabitScheduledOn(vertex, date.getTime());
    const met = isDayMet(vertex, iso, counts, dayValues);
    if (scheduled) {
      recentScheduled += 1;
      if (met) recentMet += 1;
    } else if (met) {
      // Bonus activity on a rest day counts positively!
      recentScheduled += 1;
      recentMet += 1;
    }
  }
  const recentPercent =
    recentScheduled > 0 ? Math.round((recentMet / recentScheduled) * 100) : 0;

  // Current streak (graceful: if today isn't met yet, keep yesterday's active streak visible)
  const todayMet =
    todaySummary.tier === "met" || todaySummary.tier === "exceeded";
  let currentStreak = 0;
  const startDelta = todayMet ? 0 : -1;
  for (let delta = startDelta; delta >= -365; delta -= 1) {
    const date = shiftDay(today, delta);
    const iso = localDay(date.getTime());
    const scheduled = isHabitScheduledOn(vertex, date.getTime());
    const met = isDayMet(vertex, iso, counts, dayValues);
    if (met) {
      currentStreak += 1;
    } else if (!scheduled) {
      // Rest days never break a streak.
      continue;
    } else {
      break;
    }
  }

  // Best streak across recorded history (bounded to 365 days before earliest record or today)
  const allTimestamps = vertex.measure
    ? (vertex.entries ?? []).map((e) => e.at)
    : vertex.completions;
  let bestStreak = currentStreak;
  if (allTimestamps.length > 0) {
    const earliestTs = Math.min(...allTimestamps);
    const earliestDate = new Date(earliestTs);
    const earliest = dayStart(
      earliestDate.getFullYear(),
      earliestDate.getMonth(),
      earliestDate.getDate(),
    );
    const spanDays = Math.min(
      730,
      Math.max(
        0,
        Math.round((today.getTime() - earliest.getTime()) / 86400000),
      ),
    );
    let run = 0;
    for (let delta = -spanDays; delta <= 0; delta += 1) {
      const date = shiftDay(today, delta);
      const iso = localDay(date.getTime());
      const scheduled = isHabitScheduledOn(vertex, date.getTime());
      const met = isDayMet(vertex, iso, counts, dayValues);
      if (met) {
        run += 1;
        if (run > bestStreak) bestStreak = run;
      } else if (!scheduled) {
        continue;
      } else {
        run = 0;
      }
    }
  }

  // Encouraging, low-shame ADHD prompt
  let encouragement: string;
  if (todaySummary.tier === "exceeded") {
    encouragement =
      currentStreak > 1
        ? `Above and beyond! ${currentStreak} days strong.`
        : "Above and beyond today — great momentum!";
  } else if (todaySummary.tier === "met") {
    encouragement =
      currentStreak > 1
        ? `Today complete! ${currentStreak} days in a row.`
        : "Today's tile is lit — nice work!";
  } else if (todaySummary.tier === "partial") {
    encouragement = "You've already started today — finish strong!";
  } else if (!todaySummary.scheduled) {
    encouragement =
      currentStreak > 0
        ? `Rest day — your ${currentStreak}-day streak is safe.`
        : "Scheduled rest day — recharge guilt-free.";
  } else if (currentStreak > 0) {
    encouragement = `Today's tile is waiting — keep your ${currentStreak}-day rhythm going!`;
  } else if (recentMet > 0) {
    encouragement = `Welcome back! Light up today's tile — ${recentMet} of last ${recentScheduled} days done.`;
  } else {
    encouragement = "Start small — one check-in lights up today's tile.";
  }

  return {
    currentStreak,
    bestStreak,
    todayTier: todaySummary.tier,
    todayScheduled: todaySummary.scheduled,
    recentMet,
    recentScheduled,
    recentPercent,
    last7Days,
    encouragement,
  };
}

/** Determine whether logging one more rep/value today hits the daily target. */
export function willMeetTodayGoal(
  vertex: HabitVertex,
  addedValue?: number,
  now = Date.now(),
): { meetsGoal: boolean; stepIndex: number } {
  const { counts, dayValues } = buildHabitDayMaps(vertex);
  const todayIso = localDay(now);
  if (!vertex.measure) {
    const before = counts.get(todayIso) ?? 0;
    const after = before + 1;
    const target = dailyRepTarget(vertex);
    return {
      meetsGoal: before < target && after >= target,
      stepIndex: before,
    };
  }
  const existing = dayValues.get(todayIso) ?? [];
  const nextValues =
    addedValue !== undefined ? [...existing, addedValue] : existing;
  const beforeTier = evaluateMeasuredDay(vertex.measure, existing).tier;
  const afterTier = evaluateMeasuredDay(vertex.measure, nextValues).tier;
  const wasMet = beforeTier === "met" || beforeTier === "exceeded";
  const nowMet = afterTier === "met" || afterTier === "exceeded";
  return {
    meetsGoal: !wasMet && nowMet,
    stepIndex: existing.length,
  };
}
