import { useEffect, useMemo, useState } from "react";
import type { GoalNode, GoalTree, State } from "./model";

type Point = { x: number; y: number };
type Placement = Point & Pick<GoalNode, "size">;
export const GRID_STEP = 40;

/** Search successive square boundaries until even the nearest point of
 * the next boundary is farther away than the best free cell. */
export function snapGrid(
  point: Point,
  nodes: GoalNode[],
  moving: string,
): Point {
  if (
    !Number.isSafeInteger(Math.round(point.x)) ||
    !Number.isSafeInteger(Math.round(point.y))
  )
    return point;
  const cell = (v: number) => Math.round(v / GRID_STEP);
  const taken = new Set(
    nodes
      .filter((n) => n.id !== moving && n.bucketId !== moving)
      .map((n) => `${cell(n.x)},${cell(n.y)}`),
  );
  const cx = cell(point.x),
    cy = cell(point.y);
  let nearest = point,
    distance = Infinity;
  for (let r = 0; (r - 0.5) * GRID_STEP < distance; r++) {
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j += Math.abs(i) === r ? 1 : 2 * r) {
        if (taken.has(`${cx + i},${cy + j}`)) continue;
        const x = (cx + i) * GRID_STEP,
          y = (cy + j) * GRID_STEP;
        const d = Math.hypot(x - point.x, y - point.y);
        if (d < distance) {
          nearest = { x, y };
          distance = d;
        }
      }
    }
  }
  return nearest;
}

interface Preferences {
  grid: boolean;
  folded: Map<string, boolean>;
  placements: Map<string, Placement>;
}

function loadPreferences(key: string, remember: boolean): Preferences {
  if (remember) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? "null");
      if (raw) {
        const folded = new Map<string, boolean>();
        const placements = new Map<string, Placement>();
        for (const [id, value] of raw.folded)
          if (typeof value === "boolean") folded.set(id, value);
        for (const [id, p] of raw.placements)
          if (
            Number.isFinite(p.x) &&
            Number.isFinite(p.y) &&
            (!p.size ||
              (Number.isFinite(p.size.width) && Number.isFinite(p.size.height)))
          )
            placements.set(id, p);
        return { grid: raw.grid === true, folded, placements };
      }
    } catch {
      /* Corrupt or unavailable device preferences. */
    }
  }
  return { grid: false, folded: new Map(), placements: new Map() };
}

// Graph keys distinguish occurrences. Only source IDs cross the domain boundary.
export function projectGraph(
  state: State,
  tree: GoalTree | undefined,
  prefs: Preferences,
) {
  const sources = new Map<string, GoalNode>();
  const children = new Map<string, GoalNode[]>();
  const native: GoalNode[] = [];
  for (const node of state.nodes) {
    if (node.finishedAt !== undefined && !tree?.showFinished) continue;
    if (node.treeId === tree?.id) native.push(node);
    if (node.parentId !== null) {
      const list = children.get(node.parentId) ?? [];
      list.push(node);
      children.set(node.parentId, list);
    }
  }
  const reserved = new Set(native.map((n) => n.id));
  const visible: GoalNode[] = [];
  const collapsed = new Map<string, boolean>();
  const placements = new Map(prefs.placements);
  const pending = native
    .filter((n) => !n.parentId)
    .map((node) => ({ node, source: node, path: [] as string[] }));
  const occupied = new Set<string>();
  const slot = (p: Point) =>
    `${Math.round(p.x / 200)},${Math.round(p.y / 160)}`;
  for (const n of native) occupied.add(slot(n));
  for (const p of placements.values()) occupied.add(slot(p));
  function place(parent: Point): Point {
    const y = parent.y + 160;
    for (let i = 0; ; i++) {
      const x = parent.x + (i % 2 === 0 ? -1 : 1) * Math.ceil(i / 2) * 200;
      if (i > occupied.size + 1 || !occupied.has(slot({ x, y }))) {
        occupied.add(slot({ x, y }));
        return { x, y };
      }
    }
  }
  for (let i = 0; i < pending.length; i++) {
    const { node, source, path } = pending[i]!;
    sources.set(node.id, source);
    visible.push(node);
    const own = children.get(source.id) ?? [];
    const linked = source.linkedTreeId
      ? (children.get(source.linkedTreeId) ?? [])
      : [];
    if (!own.length && !linked.length) continue;
    const folded = prefs.folded.get(node.id) ?? !!source.linkedTreeId;
    collapsed.set(node.id, folded);
    if (folded) continue;
    function append(child: GoalNode, branch: string[]) {
      if (!branch.length) {
        pending.push({ node: child, source: child, path: branch });
        return;
      }
      let id = JSON.stringify([...branch, child.id]);
      while (reserved.has(id)) id = ":" + id;
      const position: Placement = placements.get(id) ?? place(node);
      placements.set(id, position);
      const display = {
        ...child,
        x: position.x,
        y: position.y,
        id,
        parentId: node.id,
      };
      if (position.size) display.size = position.size;
      // Bucket membership on another canvas must never capture local drags.
      delete display.bucketId;
      pending.push({ node: display, source: child, path: branch });
    }
    // Preserve pre-existing local edges from older workspaces.
    for (const child of own) append(child, path);
    if (linked.length) {
      const branch = [...path, source.id];
      for (const child of linked) append(child, branch);
    }
  }
  // Preserve native drawing order, including bucket stacking.
  const nodes = [
    ...native.filter((n) => sources.has(n.id)),
    ...visible.filter((n) => n.treeId !== tree?.id),
  ];
  return { nodes, sources, collapsed, placements };
}

export function useGraphView(
  state: State,
  tree: GoalTree | undefined,
  remember: boolean,
) {
  const key = `hyperforest.graph-layout.${tree?.id ?? ""}`;
  const [views, setViews] = useState(new Map<string, Preferences>());
  const prefs = useMemo(
    () => views.get(key) ?? loadPreferences(key, remember),
    [views, key, remember],
  );
  const projection = useMemo(
    () => projectGraph(state, tree, prefs),
    [state, tree, prefs],
  );
  const { placements } = projection;
  useEffect(() => {
    // Freeze first placements so later edits on either canvas cannot move them.
    if (placements.size !== prefs.placements.size) {
      setViews((previous) =>
        new Map(previous).set(key, { ...prefs, placements }),
      );
      return;
    }
    if (!tree || !remember) return;
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          grid: prefs.grid,
          folded: [...prefs.folded],
          placements: [...prefs.placements],
        }),
      );
    } catch {
      /* Device storage may be unavailable. */
    }
  }, [key, prefs, placements, remember, tree]);
  function update(change: Partial<Preferences>) {
    setViews((previous) =>
      new Map(previous).set(key, { ...prefs, placements, ...change }),
    );
  }
  return {
    ...projection,
    grid: prefs.grid,
    toggleGrid: () => update({ grid: !prefs.grid }),
    fold: (id: string, value: boolean) =>
      update({ folded: new Map(prefs.folded).set(id, value) }),
    place: (id: string, p: Placement) =>
      update({
        placements: new Map(placements).set(id, {
          ...placements.get(id),
          ...p,
        }),
      }),
  };
}
export type GraphView = ReturnType<typeof useGraphView>;
