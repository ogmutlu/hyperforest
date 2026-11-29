import { expect, it } from "vitest";
import { apply, validateState } from "../src/domainClient";
import type { State } from "../src/model";
import { sampleWorkspace } from "./sampleWorkspace";
import { archiveBackup, exportArchive } from "../src/export";

function setup() {
  return apply(
    sampleWorkspace(1000),
    {
      type: "add",
      id: "habit",
      parentId: "project",
      title: "Daily practice",
      vertex: { kind: "habit", frequency: 1, interval: "day" },
    },
    1000,
  );
}
function history(state: State) {
  const vertex = state.nodes.find((node) => node.id === "habit")!.vertex;
  if (vertex?.kind !== "habit") throw new Error("Not a habit");
  return vertex.completions;
}
it("edits large habit histories, sorts timestamps, and preserves archive roundtrips", () => {
  let state = setup();
  const records = Array.from(
    { length: 600 },
    (_, index) => 1000 + index * 1000,
  ).reverse();
  state = apply(
    state,
    {
      type: "setHabitHistory",
      id: "habit",
      expected: [],
      completions: records,
    },
    700000,
  );
  expect(history(state)).toEqual([...records].reverse());
  const restored = validateState(
    JSON.parse(archiveBackup(exportArchive(state, 700000))),
  );
  expect(history(restored)).toEqual(history(state));
  const next = apply(
    restored,
    {
      type: "setHabitHistory",
      id: "habit",
      expected: history(restored),
      completions: history(restored).slice(0, 400),
    },
    700000,
  );
  expect(history(next)).toHaveLength(400);
  expect(
    history(
      apply(next, { type: "recordHabit", id: "habit", undo: true }, 700000),
    ),
  ).toHaveLength(399);
});
it("rejects stale, future, non-habit, and finished history edits without changing the source", () => {
  const state = apply(setup(), { type: "recordHabit", id: "habit" }, 2000);
  expect(() =>
    apply(
      state,
      { type: "setHabitHistory", id: "habit", expected: [], completions: [] },
      3000,
    ),
  ).toThrow(/another tab/);
  expect(() =>
    apply(
      state,
      { type: "setHabitHistory", id: "habit", completions: [4000] },
      3000,
    ),
  ).toThrow(/no later/);
  expect(() =>
    apply(
      state,
      { type: "setHabitHistory", id: "read", completions: [] },
      3000,
    ),
  ).toThrow(/Only habits/);
  const finished = apply(
    state,
    { type: "complete", id: "habit", sessionId: "done" },
    3000,
  );
  expect(() =>
    apply(
      finished,
      { type: "setHabitHistory", id: "habit", completions: [] },
      3000,
    ),
  ).toThrow(/Finished/);
  expect(history(state)).toEqual([2000]);
});

it("edits valued habit targets and updates existing valued entries in place", () => {
  let state = apply(
    sampleWorkspace(1000),
    {
      type: "add",
      id: "pages",
      parentId: "project",
      title: "Read daily",
      vertex: {
        kind: "habit",
        frequency: 1,
        interval: "day",
        measure: {
          valueKind: "number",
          bound: "atLeast",
          target: 20,
          unit: "pages",
          aggregate: "sum",
        },
      },
    },
    1000,
  );
  state = apply(state, { type: "recordHabit", id: "pages", value: 12 }, 2000);
  state = apply(state, { type: "recordHabit", id: "pages", value: 8 }, 3000);

  // Edit target, unit, and schedule while preserving entries.
  state = apply(
    state,
    {
      type: "configureVertex",
      id: "pages",
      vertex: {
        kind: "habit",
        frequency: 1,
        interval: "custom",
        weekdays: ["mon", "wed", "fri"],
        measure: {
          valueKind: "number",
          bound: "atLeast",
          target: 30,
          unit: "pp",
          aggregate: "sum",
        },
      },
    },
    4000,
  );

  // Update an existing entry's value in place.
  const before = state.nodes.find((n) => n.id === "pages")!.vertex!;
  if (before.kind !== "habit") throw new Error("Not a habit");
  expect(before.measure?.target).toBe(30);
  expect(before.measure?.unit).toBe("pp");
  expect(before.entries).toEqual([
    { at: 2000, value: 12 },
    { at: 3000, value: 8 },
  ]);

  state = apply(
    state,
    {
      type: "setHabitHistory",
      id: "pages",
      expectedEntries: before.entries ?? [],
      entries: [
        { at: 2000, value: 15 },
        { at: 3000, value: 18 },
      ],
    },
    5000,
  );
  const after = state.nodes.find((n) => n.id === "pages")!.vertex!;
  if (after.kind !== "habit") throw new Error("Not a habit");
  expect(after.entries).toEqual([
    { at: 2000, value: 15 },
    { at: 3000, value: 18 },
  ]);
});
