import "../setup";
import { apply, syncAchievements } from "../../src/domainClient";
import { focusDay } from "../../src/calendar";
import { sampleWorkspace } from "../sampleWorkspace";
import { expect, test } from "@playwright/test";

test("valued habits and full-screen achievements trophy hall with Steam toasts", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("hyperforest.tutorial.web.v1", "seen");
    localStorage.setItem("hyperforest.tutorial.desktop.v1", "seen");
  });
  await page.goto("./");

  // Create first hypertree -> triggers First Seed Steam toast!
  await page
    .getByRole("button", { name: /Create your first hypertree/i })
    .click();
  await page.getByLabel("Hypertree name", { exact: true }).fill("Thesis");
  await page.getByRole("button", { name: "Create hypertree" }).click();

  await expect(page.getByTestId("achievement-toast")).toBeVisible();
  await expect(page.getByTestId("achievement-toast")).toContainText(
    "First Seed",
  );

  // Create a valued habit (pages read >= 30/day)
  await page
    .getByRole("button", { name: "Create habit vertex", exact: true })
    .click();
  await page.getByLabel("Goal name", { exact: true }).fill("Read papers");
  await page
    .getByLabel("Tracking mode", { exact: true })
    .selectOption("number");
  await page.getByLabel("Target value", { exact: true }).fill("30");
  await page.getByLabel("Habit unit", { exact: true }).fill("pages");
  await page.getByRole("button", { name: "Create vertex" }).click();

  // Select the valued habit and log 35 pages -> meets target!
  await page
    .getByRole("button", { name: "Select Read papers", exact: true })
    .click();
  await page.getByLabel("Habit value", { exact: true }).fill("35");
  await page.getByRole("button", { name: "Record value", exact: true }).click();
  await expect(page.getByLabel("Habit progress")).toContainText(
    "35 / 30 pages",
  );

  // Topbar shows compact core & daily status bars next to trophy icon
  await expect(page.getByTestId("achievements-status-bars")).toBeVisible();

  // Open full-screen Achievements Trophy Hall
  await page.getByRole("button", { name: "Achievements", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Achievements",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Today’s Wins");
  await expect(dialog).toContainText("7h Today");
  await expect(dialog).toContainText("Almost There");
  await expect(dialog).toContainText("First Seed");
  await expect(dialog).toContainText("Measured Progress");
  // Locked hidden achievements stay completely invisible (only a Steam-style remaining count appears).
  await expect(dialog).not.toContainText("Hidden achievement");
  await expect(dialog).not.toContainText("Strict Formalist");
  await expect(dialog.getByTestId("achievements-hidden-footer")).toContainText(
    "secret achievements remaining",
  );

  // Close back to forest
  await page
    .getByRole("button", { name: "Close achievements", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);

  // Open Session history and verify the monthly focus calendar renders
  await page
    .getByRole("button", { name: "Session history", exact: true })
    .click();
  await expect(page.getByTestId("history-calendar")).toBeVisible();
});

test("the focus preference announces the first three daily focus milestones together", async ({
  page,
}) => {
  const noon = new Date(2026, 10, 4, 12).getTime();
  const workspace = syncAchievements(sampleWorkspace(noon - 1000), noon, true);
  await page.clock.install({ time: noon });
  await page.addInitScript((workspace) => {
    localStorage.setItem("hyperforest.tutorial.web.v1", "seen");
    localStorage.setItem("hyperforest.workspace.v1", JSON.stringify(workspace));
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      localStorage.setItem("test.achievement-sound", "played");
      return start.apply(this, args);
    };
  }, workspace);
  await page.goto("./");

  const achievements = page.getByRole("dialog", {
    name: "Achievements",
    exact: true,
  });
  const button = page.getByRole("button", {
    name: "Achievements",
    exact: true,
  });
  await button.click();
  const duringFocus = achievements.getByRole("switch", {
    name: /During focus/,
  });
  await expect(duringFocus).toHaveAttribute("aria-checked", "false");
  await duringFocus.click();
  await page.reload();
  await button.click();
  await expect(duringFocus).toHaveAttribute("aria-checked", "true");
  await achievements
    .getByRole("button", { name: "Close achievements" })
    .click();

  await page
    .getByRole("button", { name: "Select Read & wonder", exact: true })
    .click();
  await page.getByRole("button", { name: "Focus", exact: true }).click();
  const focus = page.getByRole("dialog", {
    name: "Focus session",
    exact: true,
  });
  await expect(focus).toHaveAttribute("data-running", "true");
  const toast = page.getByTestId("achievement-toast");
  const sound = () =>
    page.evaluate(() => localStorage.getItem("test.achievement-sound"));
  for (const minutes of [15, 15]) {
    await page.clock.fastForward(minutes * 60_000 + 1000);
    await expect(achievements).toHaveCount(0);
    await expect(toast).toHaveCount(0);
    expect(await sound()).toBeNull();
  }

  await page.clock.fastForward(30 * 60_000);
  await expect(achievements).toBeVisible();
  for (const id of ["quarter_hour", "half_hour", "first_hour"]) {
    const win = achievements.locator(`[data-achievement-id="daily:${id}"]`);
    await expect(win).toHaveClass(/completed.*highlighted/);
    await expect(win).toContainText("Completed today");
  }
  await expect.poll(sound).toBe("played");
  await achievements
    .getByRole("button", { name: "Close achievements" })
    .click();
  await expect(focus).toHaveAttribute("data-running", "true");
  await page.clock.fastForward(3000);
  await expect(achievements).toHaveCount(0);
  await expect(toast).toHaveCount(0);
});

test("the early daily milestones wait for one hour across saved sessions", async ({
  page,
}) => {
  const noon = new Date(2026, 10, 4, 12).getTime();
  const startedAt = noon - 45 * 60_000;
  const state = apply(
    sampleWorkspace(startedAt - 1000),
    {
      type: "addSession",
      id: "morning",
      nodeId: "read",
      startedAt,
      durationMs: 30 * 60_000,
    },
    noon,
  );
  const workspace = syncAchievements(state, noon, true);
  await page.clock.install({ time: noon });
  await page.addInitScript(
    ({ workspace, day }) => {
      localStorage.setItem("hyperforest.tutorial.web.v1", "seen");
      localStorage.setItem(
        "hyperforest.workspace.v1",
        JSON.stringify(workspace),
      );
      localStorage.setItem("hyperforest.achievements.during-focus", "true");
      localStorage.setItem(
        "hyperforest.achievements.daily-seen",
        JSON.stringify({
          day,
          ids: ["daily:first_spark"],
        }),
      );
    },
    { workspace, day: focusDay(noon) },
  );
  await page.goto("./");

  const achievements = page.getByRole("dialog", {
    name: "Achievements",
    exact: true,
  });
  const button = page.getByRole("button", {
    name: "Achievements",
    exact: true,
  });
  await button.click();
  await expect(
    achievements.getByText("30m Today", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("hyperforest.achievements.daily-seen")!)
          .ids,
    ),
  ).toEqual(["daily:first_spark"]);
  await achievements
    .getByRole("button", { name: "Close achievements" })
    .click();
  await page
    .getByRole("button", { name: "Select Read & wonder", exact: true })
    .click();
  await page.getByRole("button", { name: "Focus", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Focus session", exact: true }),
  ).toHaveAttribute("data-running", "true");

  await page.clock.fastForward(30 * 60_000 + 1000);
  await expect(achievements).toBeVisible();
  for (const id of ["quarter_hour", "half_hour", "first_hour"]) {
    await expect(
      achievements.locator(`[data-achievement-id="daily:${id}"]`),
    ).toHaveClass(/completed.*highlighted/);
  }
});
