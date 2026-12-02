import { expect } from "e2e";
import { environmentId, runPromise, test, WEB } from "./fieldpane.ts";
import { SECOND_HOME, startSecondServer } from "./second-server.ts";

test(
  "Local and remote home folders appear before a project exists",
  WEB,
  async ({ fieldpane, app, screen, browser }) => {
    await fieldpane.project("regular-project");
    await fieldpane.open("/settings/labs");
    await screen.getByLabel("Boring sidebar (group by project)", { exact: true }).tap();
    await screen.getByLabel("Two-line folder rows", { exact: true }).waitFor();

    const base = app.baseUrl ?? "";
    const localId = await runPromise(environmentId(base));
    const remote = startSecondServer(base, SECOND_HOME);
    try {
      const { host, token } = await remote.ready;
      const remoteId = await runPromise(environmentId(host));
      await fieldpane.open("/settings/connections");
      await screen.getByRole("button", "Add environment").tap();
      const dialog = screen.getByRole("dialog");
      await dialog.getByPlaceholder("backend.example.com").fill(host);
      await dialog.getByPlaceholder("PAIRCODE").fill(token);
      await dialog.getByRole("button", "Add environment").tap();
      await screen.getByRole("button", "List", { exact: true }).tap();
      await screen.getByRole("button", "More actions for Scenario").waitFor();
      await app.open("/");

      const localHome = browser.locator(`[data-sidebar-row="device:${localId}"]`);
      const remoteHome = browser.locator(`[data-sidebar-row="device:${remoteId}"]`);
      await expect(localHome).toBeVisible();
      await expect(remoteHome).toHaveAttribute("aria-description", SECOND_HOME);
      await remoteHome.tap();
      const folder = browser.locator(`[data-sidebar-row="folder:${remoteId}:${SECOND_HOME}"]`);
      await expect(folder).toBeVisible();
      await expect(browser.locator("[data-draft-project-trigger]")).toContainText("Scenario");
      await expect(localHome).toBeVisible();
      await app.screenshot("connected-home-folders");
      await app.open("/");
      await expect(folder).toBeVisible();
      await expect(remoteHome).toHaveCount(0);
    } finally {
      await remote.stop();
    }
  },
);
