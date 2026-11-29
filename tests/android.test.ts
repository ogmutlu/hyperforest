import { expect, it, vi } from "vitest";
import { loadAndroidWorkspace } from "../src/android";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

it("publishes Android edits after saving and loads the saved workspace on restart", async () => {
  let saved: string | null = null;
  let fail = true;
  const saveStarted = deferred();
  const allowSave = deferred();

  invoke.mockImplementation(
    async (command: string, args?: { contents: string }) => {
      if (command === "android_load_workspace") return saved;
      if (command !== "android_save_workspace")
        throw new Error(`Unexpected command: ${command}`);
      if (fail) throw new Error("Storage unavailable");
      saveStarted.resolve();
      await allowSave.promise;
      saved = args!.contents;
    },
  );

  const workspace = await loadAndroidWorkspace();
  const create = { type: "create", id: "root", title: "Offline" } as const;
  await expect(workspace.commit(create, 1000)).rejects.toThrow(
    "Storage unavailable",
  );
  expect(workspace.getSnapshot().trees).toEqual([]);

  fail = false;
  const creating = workspace.commit(create, 1000);
  const adding = workspace.commit(
    { type: "add", id: "child", parentId: "root", title: "Next step" },
    1001,
  );
  await saveStarted.promise;
  expect(workspace.getSnapshot().trees).toEqual([]);
  allowSave.resolve();
  await Promise.all([creating, adding]);

  const reopened = await loadAndroidWorkspace();
  expect(reopened.getSnapshot()).toEqual(workspace.getSnapshot());
  expect(reopened.getSnapshot().nodes.map((node) => node.id)).toEqual([
    "root",
    "child",
  ]);
});
