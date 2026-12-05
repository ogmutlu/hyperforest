import "../setup";
import { expect, test } from "@playwright/test";
import { parse } from "yaml";
import { apply, syncAchievements } from "../../src/domainClient";
import { diskPayload } from "../../src/desktop";
import type { State } from "../../src/model";
import { installDesktopMock } from "./desktopHarness";
import { sampleWorkspace } from "../sampleWorkspace";

for (const [choice, elapsed] of [
  ["Count everything", 11_400_000],
  ["Count to last checkpoint", 600_000],
  ["Count nothing", null],
] as const) {
  test(`desktop focus recovery: ${choice.toLowerCase()}`, async ({ page }) => {
    const reopenedAt = new Date(2026, 10, 4, 17).getTime();
    const checkpointAt = reopenedAt - 3 * 60 * 60 * 1000;
    const runningSince = checkpointAt - 600_000;
    const state = syncAchievements(
      apply(
        sampleWorkspace(runningSince - 1000),
        { type: "start", id: "read" },
        runningSince,
      ),
      checkpointAt,
      true,
    );
    const payload = diskPayload(state, checkpointAt);
    await page.clock.setFixedTime(reopenedAt);
    await installDesktopMock(page, {
      directory: "/tmp/hyperforest-desktop-test",
      yaml: payload.yaml,
      notes: payload.notes,
    });
    await page.addInitScript(() => {
      localStorage.setItem("hyperforest.tutorial.desktop.v1", "seen");
    });
    const readDisk = async () =>
      parse(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("test.desktop.files")!).yaml,
        ),
      ) as State & { focusCheckpointAt?: number };

    await page.goto("./");
    const prompt = page.getByRole("dialog", {
      name: "Recover interrupted focus session",
    });
    await expect(prompt).toContainText("03:00:00");
    await expect(
      page.getByRole("dialog", { name: "Focus session", exact: true }),
    ).toHaveCount(0);
    expect((await readDisk()).focusCheckpointAt).toBe(checkpointAt);
    await prompt.getByRole("button", { name: choice, exact: true }).click();
    await expect(prompt).toHaveCount(0);
    const saved = await readDisk();
    expect(saved.focus).toEqual(
      elapsed === null
        ? null
        : expect.objectContaining({
            runningSince: null,
            elapsedMs: elapsed,
            periods: [{ start: runningSince, end: runningSince + elapsed }],
          }),
    );
    expect(saved.sessions).toEqual([]);
    expect(saved.focusCheckpointAt).toBeUndefined();

    await page.reload();
    await expect(prompt).toHaveCount(0);
    await expect(await readDisk()).toMatchObject({ focus: saved.focus });
  });
}
