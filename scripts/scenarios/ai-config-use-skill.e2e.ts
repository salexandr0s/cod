// @effect-diagnostics nodeBuiltinImport:off -- The scenario installs a local provider fixture in its isolated server home.
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { expect } from "e2e";
import { FIELDPANE_HOME } from "../e2e.config.ts";
import { test, WEB } from "./fieldpane.ts";

// Claude's initialization handshake is enough to report a signed-in provider. The real
// adapter discovers the skill on disk, and opening the draft never starts an agent turn.
const claude = `#!/usr/bin/env node
if (process.argv.includes("--version")) {
  console.log("2.1.200 (Claude Code)");
} else {
  const lines = require("node:readline").createInterface({ input: process.stdin });
  lines.on("line", (line) => {
    const request = JSON.parse(line);
    if (request.type !== "control_request") return;
    const response = request.request.subtype === "initialize"
      ? { commands: [], models: [], account: { tokenSource: "test" } } : {};
    console.log(JSON.stringify({ type: "control_response", response: {
      subtype: "success", request_id: request.request_id, response
    } }));
  });
}
`;

test(
  "Open a library skill in a different checkout as an unsent draft",
  WEB,
  async ({ fieldpane, screen, browser, app }) => {
    const skillFile =
      "---\nname: review-example\ndescription: Check a change\n---\n# Review example";
    const library = await fieldpane.project("AI_Config", {
      "claude/skills/review-example/SKILL.md": skillFile,
      "claude/skills/review-release/SKILL.md": "# Review release notes",
    });
    const target = await fieldpane.project("Review target", {
      ".claude/skills/review-example/SKILL.md": skillFile,
    });
    const thread = await fieldpane.thread({
      project: library,
      title: "Library",
      messages: ["Open the library"],
    });
    const settingsFile = NodePath.join(FIELDPANE_HOME, "userdata/settings.json");
    const original = await NodeFSP.readFile(settingsFile, "utf8");
    const settings = JSON.parse(original);
    const binaryPath = NodePath.join(FIELDPANE_HOME, "bin", "scenario-claude.cjs");
    const homePath = NodePath.join(FIELDPANE_HOME, "scenario-claude-home");
    await NodeFSP.mkdir(homePath, { recursive: true });
    await NodeFSP.writeFile(binaryPath, claude, { mode: 0o755 });
    const alternateHome = NodePath.join(FIELDPANE_HOME, "alternate-claude-home");
    const alternateSkill = NodePath.join(alternateHome, "skills", "review-example");
    await NodeFSP.mkdir(alternateSkill, { recursive: true });
    await NodeFSP.writeFile(NodePath.join(alternateSkill, "SKILL.md"), skillFile);
    settings.providerInstances["alternate-claude"] = {
      driver: "claudeAgent",
      displayName: "Alternate Claude",
      enabled: true,
      config: { binaryPath, homePath: alternateHome },
    };
    settings.providerInstances["skill-check"] = {
      driver: "claudeAgent",
      displayName: "Skill check",
      enabled: true,
      config: { binaryPath, homePath },
    };
    try {
      await NodeFSP.writeFile(settingsFile, JSON.stringify(settings));
      await fieldpane.open(thread);
      await screen.getByRole("button", "AI configuration").tap();
      await screen.getByRole("searchbox", "Search library").fill("review");
      const useSkill = screen.getByRole("button", "Use review-example in a new thread");
      await screen.getByRole("button", "Use review-release in a new thread").waitFor();
      await app.screenshot("skill-search-actions");
      await useSkill.press("Enter");
      await screen.getByRole("button", "Close", { exact: true }).tap();
      await expect
        .poll(() =>
          browser.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? null),
        )
        .toBe("Use review-example in a new thread");
      await expect(screen.getByRole("searchbox", "Search library")).toHaveValue("review");
      await useSkill.tap();
      const task = screen.getByRole("textbox", "Task instructions (optional)");
      const instructions = "Review the checkout changes.\nStart with the tests.";
      await task.fill(instructions);
      const project = screen.getByRole("combobox", "Destination project");
      await project.tap();
      await screen.getByRole("option", /^AI_Config/).tap();
      await screen.getByRole("combobox", "Provider").tap();
      await screen.getByRole("option", "Skill check").tap();
      await expect(screen.getByText("This skill is unavailable in this checkout.")).toBeVisible({
        timeout: 60_000,
      });
      await expect(screen.getByRole("button", "Open draft")).toBeDisabled();
      await screen.getByRole("button", "Check Alternate Claude").tap();
      await expect(screen.getByRole("button", "Open draft")).toBeEnabled({ timeout: 60_000 });
      await expect(task).toHaveValue(instructions);
      await project.tap();
      await screen.getByRole("option", /^Review target/).tap();
      await screen.getByRole("combobox", "Provider").tap();
      await screen.getByRole("option", "Skill check").tap();
      await expect(
        screen.getByText(".claude/skills/review-example/SKILL.md", { exact: true }),
      ).toBeVisible({ timeout: 60_000 });
      const installed = NodePath.join(target, ".claude/skills/review-example/SKILL.md");
      const refresh = screen.getByRole("dialog").getByRole("button", "Refresh");
      await NodeFSP.writeFile(
        installed,
        skillFile.replace("description:", "user-invocable: false\ndescription:"),
      );
      await refresh.tap();
      await expect(screen.getByRole("button", "Open draft")).toBeDisabled();
      await expect(screen.getByText("This skill is unavailable in this checkout.")).toBeVisible();
      await NodeFSP.writeFile(installed, skillFile);
      await refresh.tap();
      await expect(screen.getByRole("button", "Open draft")).toBeEnabled();
      await expect(task).toHaveValue(instructions);
      await app.screenshot("available-skill");
      await screen.getByRole("button", "Open draft").tap();
      await expect(screen.getByTestId("composer-editor")).toContainText("review-example");
      await expect
        .poll(() => browser.evaluate(() => window.location.pathname.startsWith("/draft/")))
        .toBe(true);
      await expect(screen.getByTestId("composer-editor")).toContainText(
        "Review the checkout changes.",
      );
      await expect(screen.getByTestId("composer-editor")).toContainText("Start with the tests.");
      await app.screenshot("unsent-skill-draft");

      await screen.getByRole("button", "AI configuration").tap();
      await screen.getByRole("link", /^review-example/).tap();
      await browser.setViewport({ width: 390, height: 740 });
      await screen.getByRole("button", "Use in new thread", { exact: true }).tap();
      await expect(project).toContainText("Review target");
      await expect(screen.getByRole("combobox", "Provider")).toContainText("Skill check");
      await expect(task).toHaveValue("");
      await expect(screen.getByRole("button", "Open draft")).toBeEnabled();
      await expect
        .poll(() =>
          browser.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        )
        .toBe(true);
      await expect
        .poll(() =>
          browser.evaluate(() => {
            const dialog = document.querySelector('[data-slot="dialog-popup"]');
            return (
              dialog &&
              !dialog.hasAttribute("data-starting-style") &&
              getComputedStyle(dialog).opacity === "1"
            );
          }),
        )
        .toBe(true);
      await app.screenshot("remembered-destination-narrow");
      await browser.setViewport({ width: 320, height: 440 });
      await expect
        .poll(() =>
          browser.evaluate(() => {
            const rect = document
              .querySelector('[data-slot="dialog-footer"]')
              ?.getBoundingClientRect();
            return !!rect && rect.top >= 0 && rect.bottom <= window.innerHeight + 1;
          }),
        )
        .toBe(true);
      await screen.getByRole("button", "Cancel", { exact: true }).tap();
      await expect(screen.getByRole("dialog")).toHaveCount(0);
    } finally {
      await NodeFSP.writeFile(settingsFile, original);
    }
  },
);
