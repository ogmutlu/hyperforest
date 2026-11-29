import { describe, expect, it } from "vitest";
import {
  computeHabitMomentum,
  evaluateMeasuredDay,
  willMeetTodayGoal,
  type HabitVertex,
} from "../src/habitMomentum";

function makeDay(year: number, month: number, day: number, hour = 10): number {
  return new Date(year, month - 1, day, hour, 0, 0, 0).getTime();
}

describe("habitMomentum", () => {
  it("preserves active streak gracefully before today is completed", () => {
    const now = makeDay(2026, 11, 10, 9);
    const vertex: HabitVertex = {
      kind: "habit",
      frequency: 1,
      interval: "day",
      completions: [
        makeDay(2026, 11, 7),
        makeDay(2026, 11, 8),
        makeDay(2026, 11, 9),
      ],
    };

    const momentum = computeHabitMomentum(vertex, now);
    expect(momentum.currentStreak).toBe(3);
    expect(momentum.bestStreak).toBe(3);
    expect(momentum.todayTier).toBe("empty");
    expect(momentum.last7Days).toHaveLength(7);
    expect(momentum.last7Days.at(-1)?.isToday).toBe(true);
    expect(momentum.encouragement).toContain("3-day rhythm");
  });

  it("distinguishes partial, met, and exceeded days for multi-rep habits", () => {
    const now = makeDay(2026, 11, 10, 14);
    const vertex: HabitVertex = {
      kind: "habit",
      frequency: 3,
      interval: "day",
      completions: [
        // 2 days ago: partial (1/3)
        makeDay(2026, 11, 8, 9),
        // yesterday: met (3/3)
        makeDay(2026, 11, 9, 9),
        makeDay(2026, 11, 9, 12),
        makeDay(2026, 11, 9, 15),
        // today: exceeded (4/3)
        makeDay(2026, 11, 10, 8),
        makeDay(2026, 11, 10, 9),
        makeDay(2026, 11, 10, 10),
        makeDay(2026, 11, 10, 11),
      ],
    };

    const momentum = computeHabitMomentum(vertex, now);
    expect(momentum.last7Days[4]?.tier).toBe("partial");
    expect(momentum.last7Days[5]?.tier).toBe("met");
    expect(momentum.last7Days[6]?.tier).toBe("exceeded");
    expect(momentum.currentStreak).toBe(2);
    expect(momentum.encouragement).toContain("2 days strong");
  });

  it("does not break streaks across scheduled rest days", () => {
    // 2026-11-09 is Monday, 10 is Tuesday, 11 is Wednesday
    const now = makeDay(2026, 11, 11, 12);
    const vertex: HabitVertex = {
      kind: "habit",
      frequency: 1,
      interval: "custom",
      weekdays: ["mon", "wed"],
      completions: [makeDay(2026, 11, 9), makeDay(2026, 11, 11)],
    };

    const momentum = computeHabitMomentum(vertex, now);
    expect(momentum.currentStreak).toBe(2);
    expect(momentum.last7Days[5]?.tier).toBe("off"); // Tuesday rest day
    expect(momentum.last7Days[6]?.tier).toBe("met");
  });

  it("detects when the next repetition or measured entry meets today's goal", () => {
    const now = makeDay(2026, 11, 10, 12);
    const repHabit: HabitVertex = {
      kind: "habit",
      frequency: 2,
      interval: "day",
      completions: [makeDay(2026, 11, 10, 9)],
    };
    expect(willMeetTodayGoal(repHabit, undefined, now)).toEqual({
      meetsGoal: true,
      stepIndex: 1,
    });

    const measuredHabit: HabitVertex = {
      kind: "habit",
      frequency: 1,
      interval: "day",
      completions: [],
      entries: [{ at: makeDay(2026, 11, 10, 9), value: 20 }],
      measure: {
        valueKind: "number",
        unit: "min",
        bound: "atLeast",
        target: 30,
        aggregate: "sum",
      },
    };
    expect(willMeetTodayGoal(measuredHabit, 5, now)).toEqual({
      meetsGoal: false,
      stepIndex: 1,
    });
    expect(willMeetTodayGoal(measuredHabit, 15, now)).toEqual({
      meetsGoal: true,
      stepIndex: 1,
    });
  });

  it("evaluates measured days for sum, atMost, and timeOfDay targets", () => {
    expect(
      evaluateMeasuredDay(
        {
          valueKind: "number",
          unit: "pages",
          bound: "atLeast",
          target: 20,
          aggregate: "sum",
        },
        [10],
      ).tier,
    ).toBe("partial");

    expect(
      evaluateMeasuredDay(
        {
          valueKind: "number",
          unit: "pages",
          bound: "atLeast",
          target: 20,
          aggregate: "sum",
        },
        [25],
      ).tier,
    ).toBe("exceeded");

    expect(
      evaluateMeasuredDay(
        {
          valueKind: "timeOfDay",
          unit: "",
          bound: "atMost",
          target: 450,
          aggregate: "perEntry",
        },
        [430],
      ).tier,
    ).toBe("met");
  });
});
