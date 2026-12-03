// @effect-diagnostics nodeBuiltinImport:off -- The scenario stages a local ACP provider in its disposable project.
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { expect } from "e2e";
import { FIELDPANE_HOME } from "../e2e.config.ts";
import { makeState, runPromise, test, WEB } from "./fieldpane.ts";

test(
  "A reviewer follows a coding turn and keeps expandable findings across reconnects",
  WEB,
  async ({ fieldpane, screen, app, browser }) => {
    const project = await fieldpane.project("Calculator", {
      "math.js": "export const add = () => 0;\n",
    });
    const script = NodePath.join(import.meta.dirname, "fixtures/reviewer-acp.mjs");
    const settingsPath = NodePath.join(FIELDPANE_HOME, "userdata/settings.json");
    const original = await NodeFSP.readFile(settingsPath, "utf8");
    const settings = JSON.parse(original);
    for (const role of ["coding", "review"]) {
      settings.providerInstances[role + "-fixture"] = {
        driver: "acpRegistry",
        displayName: role === "review" ? "Review fixture" : "Coding fixture",
        enabled: true,
        config: {
          source: "local",
          commandPath: process.execPath,
          commandArgs: [script, role, NodePath.join(project, "math.js")],
        },
      };
    }
    try {
      await NodeFSP.writeFile(settingsPath, JSON.stringify(settings));
      const { cli } = makeState(FIELDPANE_HOME);
      let threadId: string | undefined;
      for (let i = 0; i < 8 && !threadId; i++) {
        const started = await runPromise(
          cli(
            [
              "thread",
              "start",
              project,
              "Implement addition.",
              "--title",
              "Calculator",
              "--provider",
              "coding-fixture",
              "--model",
              "default",
              "--json",
            ],
            [0, 1],
          ),
        );
        if (started.stdout.includes("threadId")) threadId = JSON.parse(started.stdout).threadId;
      }
      if (!threadId) throw new Error("The scenario provider did not start.");
      await fieldpane.open({ threadId });
      await app.open("/settings/threads");
      const defaultReviewer = screen.getByRole("combobox", "Default reviewer");
      await defaultReviewer.tap();
      await screen.getByRole("option", /Review fixture/).tap();
      await fieldpane.open({ threadId });
      const unavailable = NodePath.join(project, "math.js.review-unavailable");
      await NodeFSP.writeFile(unavailable, "");
      await screen.getByRole("button", "Start reviewer").first().tap();
      const retry = screen.getByRole("button", "Retry review");
      await expect(retry).toBeVisible({ timeout: 60_000 });
      await NodeFSP.unlink(unavailable);
      await retry.tap();
      const finding = screen.getByText("Addition subtracts its second argument", { exact: true });
      await expect(finding).toBeVisible({ timeout: 60_000 });
      await finding.tap();
      await expect(screen.getByText("add(3, 2) returns 1.", { exact: true })).toBeVisible();
      await app.screenshot("reviewer-finding-expanded");
      await screen.getByRole("button", "Mark fixed").tap();
      await screen.getByRole("button", /^Closed/).tap();
      await expect(finding).toBeVisible();
      await screen.getByRole("button", "Stop reviewer").tap();
      await fieldpane.open({ threadId });
      await screen.getByRole("button", "Review findings").first().tap();
      await screen.getByRole("button", /^Closed/).tap();
      await finding.tap();
      await screen.getByRole("button", "Reopen").tap();
      await screen.getByRole("button", /^Open/).tap();
      await expect(finding).toBeVisible();
      await screen.getByRole("button", "Close", { exact: true }).tap();
      const composer = screen.getByRole("textbox");
      await composer.pressSequentially("Please keep the API unchanged.");
      await screen.getByRole("button", "Review findings").first().tap();
      await finding.tap();
      await screen.getByRole("button", "Draft fix request").tap();
      await expect(composer).toContainText("Please keep the API unchanged.");
      await expect(composer).toContainText("Addition subtracts its second argument");
      await browser.keyboard.press("Enter");
      await screen.getByRole("button", "Review findings").first().tap();
      await expect(screen.getByRole("button", "Open 0")).toBeVisible({ timeout: 30_000 });
      await screen.getByRole("button", /^Closed/).tap();
      await finding.tap();
      await expect(
        screen.getByText("Verified add(3, 2) returns 5.", { exact: true }),
      ).toBeVisible();
    } finally {
      await NodeFSP.writeFile(settingsPath, original);
    }
  },
);
