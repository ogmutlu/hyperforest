import { expect, test } from "@playwright/test";
import { installDesktopMock } from "./desktopHarness";

test("the focus widget shows live state and sends session controls to the desktop host", async ({
  page,
}) => {
  await installDesktopMock(page, null, "focus-widget");
  await page.goto("./");
  await expect(page.getByText("Connecting…")).toBeVisible();

  const update = (running: boolean) =>
    page.evaluate((running) => {
      const host = window as unknown as {
        testDesktopEvent: (event: string, payload: unknown) => void;
      };
      host.testDesktopEvent("hyperforest-widget-state", {
        focusName: "Read a paper",
        timer: running ? "00:12:34" : "00:12:35",
        running,
        paused: !running,
      });
    }, running);
  const lastAction = () =>
    page.evaluate(() => localStorage.getItem("test.widget-action"));

  await expect(async () => {
    await update(true);
    await expect(page.getByRole("timer")).toHaveText("00:12:34", {
      timeout: 500,
    });
  }).toPass({ timeout: 5000 });
  await expect(page.getByRole("heading")).toHaveText("Read a paper");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  expect(await lastAction()).toBe("toggle-focus");

  await update(false);
  await expect(page.getByRole("timer")).toHaveText("00:12:35");
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
  await page.getByRole("button", { name: "Save & finish" }).click();
  expect(await lastAction()).toBe("finish");
  await page.getByRole("button", { name: "Open forest" }).click();
  expect(await lastAction()).toBe("open");
});
