import { expect, it } from "vitest";
import {
  apply,
  totals,
  validateState,
  vertexSessions,
} from "../src/domainClient";
import { projectGraph, snapGrid } from "../src/graphView";
import { sampleWorkspace } from "./sampleWorkspace";
import { readWorkspace, workspaceFiles } from "../src/workspaceFiles";
import type { State } from "../src/model";

function fixture() {
  let state = sampleWorkspace(100);
  state = apply(
    state,
    { type: "create", id: "math", title: "Mathematics" },
    200,
  );
  return apply(
    state,
    {
      type: "add",
      parentId: "project",
      id: "link",
      title: "Math",
      linkedTreeId: "math",
    },
    300,
  );
}
function get(state: State, id: string) {
  return state.nodes.find((n) => n.id === id)!;
}

it("moves old local branches once, retaining focus, notes and credited sessions through backup", () => {
  let state = fixture();
  state = apply(
    state,
    { type: "add", id: "other", title: "Discover", parentId: "math" },
    400,
  );
  state = apply(
    state,
    {
      type: "addSession",
      id: "saved",
      nodeId: "ask",
      startedAt: 400,
      durationMs: 600,
    },
    1200,
  );
  state = apply(state, { type: "start", id: "read" }, 1300);
  const old = structuredClone(state);
  get(old, "discover").parentId = "link";
  get(old, "ask").notes = "keep this";
  const migrated = validateState(old);
  expect(get(migrated, "discover")).toMatchObject({
    title: "Discover (2)",
    parentId: "math",
    treeId: "math",
  });
  expect(get(migrated, "ask")).toMatchObject({
    notes: "keep this",
    treeId: "math",
    parentId: "discover",
  });
  expect(migrated.focus?.treeId).toBe("math");
  expect(migrated.sessions[0]?.treeId).toBe("math");
  expect(totals(migrated, "math", 1500).get("math")).toBe(800);
  expect(totals(migrated, "project", 1500).get("project")).toBe(800);
  expect(validateState(migrated)).toEqual(migrated);
  const files = workspaceFiles(migrated);
  const restored = readWorkspace(files.yaml, files.notes);
  expect(get(restored, "ask").notes).toBe("keep this");
  expect(restored.nodes.length).toBe(old.nodes.length);
  expect(vertexSessions(restored, "link", true)).toEqual([0]);
});

it("keeps a legacy branch intact if moving it would make a link cycle", () => {
  const old = structuredClone(fixture());
  get(old, "discover").parentId = "link";
  get(old, "discover").linkedTreeId = "math";
  const preserved = validateState(old);
  expect(get(preserved, "discover")).toMatchObject({
    treeId: "project",
    parentId: "link",
  });
});

it("routes additions and reconnections to the source and computes direct and cumulative saved history", () => {
  let state = fixture();
  state = apply(
    state,
    { type: "add", id: "new", title: "Algebra", parentId: "link" },
    400,
  );
  expect(get(state, "new")).toMatchObject({ parentId: "math", treeId: "math" });
  expect(() =>
    apply(state, { type: "connect", id: "ask", parentId: "link" }, 410),
  ).toThrow(/within this graph/);
  for (const [i, nodeId] of ["ask", "link", "new", "project"].entries()) {
    state = apply(
      state,
      {
        type: "addSession",
        id: "s" + i,
        nodeId,
        startedAt: 500 + i * 100,
        durationMs: 100,
      },
      1000,
    );
  }
  expect(vertexSessions(state, "link", false)).toEqual([1]);
  expect(vertexSessions(state, "link", true)).toEqual([1, 2]);
  expect(vertexSessions(state, "project", false)).toEqual([3]);
  expect(vertexSessions(state, "project", true)).toEqual([0, 1, 2, 3]);
  state = apply(state, { type: "delete", id: "new" }, 1100);
  expect(vertexSessions(state, "link", true)).toEqual([1]);
  expect(state.sessions).toHaveLength(4);
});

it("keeps nested links and multiple occurrences independent", () => {
  let state = fixture();
  state = apply(
    state,
    {
      type: "add",
      id: "link2",
      parentId: "share",
      title: "Also math",
      linkedTreeId: "math",
    },
    410,
  );
  state = apply(state, { type: "create", id: "books", title: "Books" }, 420);
  state = apply(
    state,
    {
      type: "add",
      id: "books-link",
      title: "Reading",
      parentId: "math",
      linkedTreeId: "books",
    },
    430,
  );
  state = apply(
    state,
    { type: "add", id: "book", title: "Logic", parentId: "books" },
    440,
  );
  const prefs = {
    grid: false,
    folded: new Map([
      ["link", false],
      ["link2", false],
    ]),
    placements: new Map(),
  };
  const first = projectGraph(state, state.trees[0], prefs);
  const links = first.nodes.filter((n) => n.title === "Reading");
  expect(links).toHaveLength(2);
  expect(links[0]!.id).not.toBe(links[1]!.id);
  expect(first.nodes.some((n) => n.title === "Logic")).toBe(false);
  prefs.folded.set(links[0]!.id, false);
  const second = projectGraph(state, state.trees[0], prefs);
  expect(second.nodes.filter((n) => n.title === "Logic")).toHaveLength(1);
});

it("finds the nearest available grid cell, including beyond a busy first ring", () => {
  const node = get(fixture(), "read");
  const occupied = [-40, 0, 40].flatMap((x) =>
    [-40, 0, 40].map((y) => ({ ...node, x, y })),
  );
  expect(snapGrid({ x: 4, y: 12 }, occupied, "other")).toEqual({ x: 0, y: 80 });
  expect(snapGrid({ x: 4, y: 12 }, occupied, "read")).toEqual({ x: 0, y: 0 });
});
