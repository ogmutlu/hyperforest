import "../setup";
import { expect, test } from "@playwright/test";
import { apply } from "../../src/domainClient";
import type { State } from "../../src/model";

test.beforeEach(async ({ page }) => {
  const t = Date.now() - 400000;
  let state: State = {
    version: 1,
    trees: [],
    nodes: [],
    sessions: [],
    focus: null,
  };
  state = apply(state, { type: "create", id: "host", title: "Research" }, t);
  state = apply(state, { type: "create", id: "math", title: "Mathematics" }, t);
  state = apply(
    state,
    {
      type: "add",
      parentId: "host",
      id: "link",
      title: "Math",
      linkedTreeId: "math",
    },
    t,
  );
  state = apply(
    state,
    {
      type: "add",
      parentId: "math",
      id: "child",
      title: "Algebra",
      vertex: { kind: "reading", resource: "", progressPercent: 53 },
    },
    t,
  );
  state = apply(
    state,
    {
      type: "edit",
      id: "host",
      title: "Research",
      notes: "",
      estimateMinutes: 1,
    },
    t,
  );
  for (const [i, nodeId] of ["host", "child"].entries()) {
    state = apply(
      state,
      {
        type: "addSession",
        id: "s" + i,
        nodeId,
        startedAt: t + 100000 * i,
        durationMs: 90000,
      },
      Date.now(),
    );
  }
  await page.addInitScript((s) => {
    localStorage.setItem("hyperforest.tutorial.web.v1", "seen");
    localStorage.setItem("hyperforest.panel-position", "top");
    if (!localStorage.getItem("hyperforest.workspace.v1"))
      localStorage.setItem("hyperforest.workspace.v1", JSON.stringify(s));
  }, state);
  await page.goto("./");
});

test("shared edits, wrapped rename outside edit mode, progress rings and scoped history", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(
    page.getByTestId("node-host").locator(".vertex-progress circle").last(),
  ).toHaveAttribute("stroke-dasharray", "100 100");
  await button("View focus history for Research").click();
  const saved = page.locator(".history-list tbody tr");
  await expect(saved).toHaveCount(2);
  await expect(
    page.getByRole("columnheader", { name: "End", exact: true }),
  ).toBeVisible();
  await button("Direct").click();
  await expect(saved).toHaveCount(1);
  await expect(saved).toContainText("Research");
  await button("Cumulative").click();
  await expect(saved).toHaveCount(2);
  await button("Close dialog").click();
  await expect(button("Select Algebra")).toHaveCount(0);
  await button("Expand Math").click();
  const child = page.locator('.goal[data-source-id="child"]');
  await expect(child.locator(".vertex-progress circle").last()).toHaveAttribute(
    "stroke-dasharray",
    "53 100",
  );
  await button("Select Algebra").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const text = "Uykudan Önce Telefon Yok";
  await page.getByLabel("Vertex name", { exact: true }).fill(text);
  await button("Save vertex name").click();
  await expect(child.locator(".node-title tspan")).toHaveCount(2);
  await button("Select Math").click();
  await button("Create vanilla vertex").click();
  await page.getByLabel("Goal name", { exact: true }).fill("Topology");
  await button("Create vertex").click();
  await expect(button("Select Topology")).toBeVisible();
  await page.getByRole("tab", { name: /Mathematics/ }).click();
  await expect(button("Select " + text)).toBeVisible();
  await expect(button("Select Topology")).toBeVisible();
  await button("Collapse Mathematics").click();
  await expect(button("Select Topology")).toHaveCount(0);
  await page.getByRole("tab", { name: /Research/ }).click();
  await expect(button("Select Topology")).toBeVisible();
  await button("Select Topology").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete subtree" }).click();
  await button("Remove subtree").click();
  await expect(button("Select Topology")).toHaveCount(0);
  await page.reload();
  await expect(button("Select " + text)).toBeVisible();
  await page.getByRole("tab", { name: /Mathematics/ }).click();
  await button("Expand Mathematics").click();
  await expect(button("Select Topology")).toHaveCount(0);
  await expect(button("Select " + text)).toBeVisible();
});

test("dragging a linked child snaps only that occurrence and keeps the source layout", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Expand Math").click();
  await button("Options").click();
  const toggle = page.getByRole("switch", { name: "Snap to grid" });
  await toggle.click();
  await button("Done").click();
  await button("Edit graph").click();
  await button("Select Research").click();
  await button("Edit goal").click();
  await page.getByLabel("Time estimate (minutes)").fill("6");
  await button("Save changes").click();
  await expect(
    page.getByTestId("node-host").locator(".vertex-progress circle").last(),
  ).toHaveAttribute("stroke-dasharray", "50 100");
  await button("Done editing").click();
  const child = page.locator('.goal[data-source-id="child"]');
  const before = await child.getAttribute("transform");
  const parent = await page.getByTestId("node-link").getAttribute("transform");
  const box = (await child
    .locator('[data-testid^="node-fill-"]')
    .boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 116, y + 21, { steps: 5 });
  await expect(page.getByTestId("snap-grid")).toBeVisible();
  await page.mouse.up();
  await expect(page.getByTestId("snap-grid")).toHaveCount(0);
  const moved = await child.getAttribute("transform");
  expect(moved).not.toEqual(before);
  expect(
    moved!
      .match(/-?\d+(?:\.\d+)?/g)!
      .map(Number)
      .map((n) => n % 40),
  ).toEqual([0, 0]);
  await expect(page.getByTestId("node-link")).toHaveAttribute(
    "transform",
    parent!,
  );
  await page.reload();
  await expect(child).toHaveAttribute("transform", moved!);
  await page.getByRole("tab", { name: /Mathematics/ }).click();
  await expect(child).toHaveAttribute("transform", "translate(550 300)");
  await button("Options").click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
});

test("the context menu opens only the clicked linked vertex's sessions even with the inspector closed", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(button("View focus history for Research")).toHaveAttribute(
    "aria-haspopup",
    "dialog",
  );
  await button("Hide vertex panel").click();
  await button("Expand Math").click();
  await button("Select Algebra").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Session history" }).click();
  await expect(page.getByText("Saved sessions for Algebra")).toBeVisible();
  await expect(page.locator(".history-list tbody tr")).toHaveCount(1);
  await expect(page.locator(".history-list tbody tr")).toContainText("Algebra");
  await button("Close dialog").click();
  await expect(button("Show vertex panel")).toBeVisible();
  await button("Session history").click();
  await expect(page.locator(".history-list tbody tr")).toHaveCount(2);
});

test("panning snaps on release at the current zoom without moving vertices", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const root = page.getByTestId("node-host");
  const original = await root.getAttribute("transform");
  await button("Options").click();
  await page.getByRole("switch", { name: "Snap to grid" }).click();
  await button("Done").click();
  await button("Zoom in").click();
  const camera = page.locator(".graph-svg > g");
  await expect(camera).toHaveAttribute(
    "transform",
    "translate(0 0) scale(1.15)",
  );
  const { x, y, scale } = await page.locator(".graph-svg").evaluate((svg) => {
    const transform = (svg as SVGSVGElement).getScreenCTM()!;
    const start = new DOMPoint(230, 150).matrixTransform(transform);
    return { x: start.x, y: start.y, scale: transform.a };
  });
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80 * scale, y - 36 * scale, { steps: 6 });
  await expect(page.getByTestId("snap-grid")).toBeVisible();
  await page.mouse.up();
  await expect(page.getByTestId("snap-grid")).toHaveCount(0);
  await expect(camera).toHaveAttribute(
    "transform",
    "translate(92 -46) scale(1.15)",
  );
  await expect(root).toHaveAttribute("transform", original!);
  await page.reload();
  await expect(camera).toHaveAttribute(
    "transform",
    "translate(92 -46) scale(1.15)",
  );
});
