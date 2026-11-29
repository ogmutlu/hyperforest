import { initializeDomain } from "./domainClient";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, Recovery } from "./App";
import { DesktopApp } from "./DesktopApp";
import { host } from "./host";
import { loadAndroidWorkspace } from "./android";
import { Workspace } from "./storage";
import { TutorialProvider } from "./Tutorial";
import "./style.css";

const element = document.getElementById("root");
if (!element) throw new Error("App root is missing");
const root = createRoot(element);
async function start(): Promise<void> {
  await initializeDomain();
  if (host === "desktop") {
    root.render(
      <TutorialProvider>
        <DesktopApp />
      </TutorialProvider>,
    );
    return;
  }
  const workspace =
    host === "android"
      ? await loadAndroidWorkspace()
      : new Workspace(localStorage);
  root.render(
    <StrictMode>
      <TutorialProvider>
        <App workspace={workspace} />
      </TutorialProvider>
    </StrictMode>,
  );
}
void start().catch((error: unknown) => root.render(<Recovery error={error} />));
