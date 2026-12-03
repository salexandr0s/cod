import { expect } from "e2e";
import { test, WEB } from "./fieldpane.ts";

test(
  "Navigate Home, tools, projects and activity from the sidebar",
  WEB,
  async ({ fieldpane, app, browser, screen }) => {
    const client = await fieldpane.project("Web client");
    const library = await fieldpane.project("Design system");
    const current = await fieldpane.thread({
      project: client,
      title: "Review the navigation",
      messages: ["Review the navigation layout."],
    });
    const paletteThread = await fieldpane.thread({
      project: library,
      title: "Update the color palette",
      messages: ["Check the theme colors."],
    });
    await fieldpane.open(current);
    const home = screen.getByLabel("Fieldpane home", { exact: true });
    await home.tap();
    await expect(
      screen.getByRole("button", "New thread in Web client", { exact: true }),
    ).toBeVisible();
    await expect(home).toHaveAttribute("aria-current", "page");
    await app.screenshot("home-current-project");
    const composer = screen.getByRole("textbox", /^Message /);
    await composer.fill("Keep this draft");
    await home.tap();
    await expect(composer).toHaveText("Keep this draft");
    await expect(composer).toBeFocused();
    await fieldpane.open(current);
    const picker = screen.getByRole("combobox", "Projects", { exact: true });
    const resize = screen.getByRole("separator", "Resize Sidebar");
    await expect(resize).toHaveAttribute("aria-valuenow", "280");
    await screen
      .getByRole("button", /Review the navigation/)
      .first()
      .waitFor();
    const newThread = screen.getByRole("button", "New thread", { exact: true });
    await expect(newThread).toHaveText("");
    const completedThread = screen.getByRole("button", /Update the color palette, Done/);
    await expect(completedThread).not.toContainText("Done");
    const searchButton = screen.getByRole("button", "Search threads", { exact: true });
    const search = screen.getByRole("combobox", "Search threads");
    await expect(searchButton).toHaveAttribute("aria-expanded", "false");
    await expect(search).toBeHidden();
    await app.screenshot("thread-navigation");
    await completedThread.press("/");
    await expect(search).toBeFocused();
    await search.fill("color palette");
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await search.press("Escape");
    await expect(completedThread).toBeFocused();
    await expect(search).toBeHidden();
    await newThread.press("Enter");
    await screen.getByRole("option", /Design system/).waitFor();
    await browser.keyboard.press("Escape");
    await resize.press("Home");
    await expect(resize).toHaveAttribute("aria-valuenow", "208");
    await resize.press("ArrowRight");
    await expect(resize).toHaveAttribute("aria-valuenow", "224");
    await fieldpane.open(current);
    await expect(resize).toHaveAttribute("aria-valuenow", "224");
    await resize.press("End");
    await expect(resize).toHaveAttribute("aria-valuenow", "640");
    await resize.dblclick();
    await expect(resize).toHaveAttribute("aria-valuenow", "280");
    await picker.tap();
    await screen.getByRole("option", /Web client/).tap();
    await searchButton.press("Enter");
    await expect(search).toBeFocused();
    await search.fill("color palette");
    await screen.getByText("No threads found", { exact: true }).waitFor();
    await app.screenshot("scoped-search");
    await screen.getByRole("button", "Search all projects").press("Enter");
    await expect(search).toBeFocused();
    const results = screen.getByRole("listbox", "Thread search results");
    const paletteResult = results.getByRole("option", /Update the color palette, Design system/);
    await expect(paletteResult).toContainText("Design system");
    await browser.keyboard.press("Enter");
    await expect(search).toBeHidden();
    await expect(screen.getByRole("button", /Update the color palette/).first()).toHaveAttribute(
      "aria-current",
      "page",
    );

    const projectsView = screen.getByRole("button", "Projects view", { exact: true });
    const activityView = screen.getByRole("button", "Activity view", { exact: true });
    await expect(activityView).toHaveAttribute("aria-pressed", "true");
    const toggleSidebar = screen.getByRole("button", "Toggle main sidebar");
    const settings = screen.getByRole("button", "Settings", { exact: true });
    const usage = screen.getByRole("button", "Usage", { exact: true });
    await toggleSidebar.tap();
    await expect(picker).toBeHidden();
    await expect(home).toBeVisible();
    await expect(activityView).toBeVisible();
    await expect(projectsView).toBeVisible();
    await browser.emulateMedia({ colorScheme: "dark" });
    await projectsView.hover();
    await expect(screen.getByText("Projects view", { exact: true })).toBeVisible();
    await app.screenshot("collapsed-navigation");
    const scheduledTasks = screen.getByRole("button", "Scheduled tasks", { exact: true });
    await scheduledTasks.tap();
    await expect(scheduledTasks).toHaveAttribute("aria-current", "page");
    await expect(screen.getByRole("main", "Scheduled tasks")).toBeVisible();
    await expect(screen.getByRole("dialog")).toHaveCount(0);
    await screen.getByRole("button", "New task").tap();
    const editor = screen.getByRole("main", "New task");
    await editor.getByRole("textbox", "Name").fill("Weekly review");
    await expect(screen.getByRole("dialog")).toHaveCount(0);
    await app.screenshot("scheduled-task-editor");
    await editor.getByRole("textbox", "Prompt").fill("Summarize this week's work.");
    await editor.getByRole("switch", "Enabled").tap();
    await editor.getByRole("button", "Create task").tap();
    await screen.getByRole("button", "Actions for Weekly review").tap();
    await screen.getByRole("menuitem", "Edit").tap();
    const savedEditor = screen.getByRole("main", "Edit task");
    await expect(savedEditor.getByRole("textbox", "Name")).toHaveValue("Weekly review");
    await savedEditor.getByRole("button", "Cancel").tap();
    await expect(screen.getByRole("main", "Scheduled tasks")).toBeVisible();
    await app.screenshot("scheduled-tasks-workspace");
    await browser.setViewport({ width: 390, height: 740 });
    await expect(screen.getByRole("button", "Actions for Weekly review")).toBeVisible();
    await expect
      .poll(() =>
        browser.evaluate(() => {
          const row = document.querySelector("main article");
          return !!row && row.scrollWidth <= row.clientWidth;
        }),
      )
      .toBe(true);
    await app.screenshot("scheduled-tasks-narrow");
    await browser.setViewport({ width: 1280, height: 800 });
    await screen.getByRole("button", "Weekly review", { exact: true }).press("Enter");
    await expect(savedEditor.getByRole("textbox", "Name")).toHaveValue("Weekly review");
    await browser.keyboard.press("Escape");
    const openFromPalette = async (label: string) => {
      await browser.keyboard.press("ControlOrMeta+k");
      await screen.getByPlaceholder("Search commands, projects, and threads...").fill(label);
      await screen.getByText(label, { exact: true }).tap();
    };
    await openFromPalette("Use Fieldpane in another app (MCP)");
    const connectApp = screen.getByRole("main", /Use Fieldpane in another app/);
    await expect(connectApp).toBeVisible();
    await expect(screen.getByRole("dialog")).toHaveCount(0);
    await connectApp.getByRole("button", "Close").tap();
    await openFromPalette("Scheduled tasks");
    await settings.tap();
    const settingsPopup = screen.getByRole("dialog", "Settings");
    await settingsPopup.getByRole("button", "Scheduled tasks").tap();
    await settingsPopup.getByRole("button", "New task").tap();
    await expect(screen.getByRole("dialog", "New task")).toBeVisible();
    await browser.keyboard.press("Escape");
    await expect(settingsPopup).toBeVisible();
    await browser.keyboard.press("Escape");
    await expect(screen.getByRole("main", "Scheduled tasks")).toBeVisible();
    const usageSummary = screen.getByRole("dialog", "Usage limits");
    const usageHeading = screen.getByRole("heading", "Usage", { exact: true });
    await usage.press("Enter");
    await expect(usageSummary.getByRole("button", "Open usage")).toBeFocused();
    await browser.keyboard.press("Escape");
    await expect(usageSummary).toHaveCount(0);
    await usage.tap();
    await expect(usageSummary).toBeVisible();
    await expect(usageHeading).toHaveCount(0);
    await expect
      .poll(() =>
        browser.evaluate(() => {
          const popup = document.querySelector('[data-slot="popover-popup"]');
          return (
            popup &&
            !popup.hasAttribute("data-starting-style") &&
            getComputedStyle(popup).opacity === "1"
          );
        }),
      )
      .toBe(true);
    await app.screenshot("usage-sidebar-summary");
    await usageSummary.getByRole("button", "Open usage").press("Enter");
    await expect(usageHeading).toBeVisible();
    await expect(usage).toHaveAttribute("aria-current", "page");
    await expect(screen.getByRole("dialog")).toHaveCount(0);
    await toggleSidebar.tap();
    await expect(picker).toBeVisible();
    await app.screenshot("usage-workspace");
    await screen.getByRole("button", "Back", { exact: true }).tap();
    await expect(usageHeading).toHaveCount(0);
    await toggleSidebar.tap();
    await expect(picker).toBeHidden();
    await usage.dblclick();
    await expect(usageHeading).toBeVisible();
    await expect(usageSummary).toHaveCount(0);
    for (const label of ["Pull requests", "Issues"]) {
      const tool = screen.getByRole("button", label, { exact: true }).first();
      await tool.tap();
      await expect(tool).toHaveAttribute("aria-current", "page");
    }
    const libraryTool = screen.getByRole("button", "AI configuration", { exact: true });
    await libraryTool.tap();
    await expect(libraryTool).toHaveAttribute("aria-current", "page");
    await home.tap();
    await expect(
      screen.getByRole("button", "New thread in Design system", { exact: true }),
    ).toBeVisible();
    await expect(picker).toBeHidden();
    await settings.tap();
    await expect(screen.getByRole("dialog")).toBeVisible();
    await browser.keyboard.press("Escape");
    await expect(screen.getByRole("dialog")).toBeHidden();
    await expect(picker).toBeHidden();
    await fieldpane.open(paletteThread);
    await projectsView.press("Enter");
    const folder = screen.getByRole("button", "Web client", { exact: true });
    await expect(folder).toBeVisible();
    await expect(projectsView).toHaveAttribute("aria-pressed", "true");
    await expect(screen.getByRole("button", /Update the color palette/).first()).toHaveAttribute(
      "aria-current",
      "page",
    );
    await activityView.tap();
    await expect(folder).toBeHidden();
    await expect(activityView).toHaveAttribute("aria-pressed", "true");
    await toggleSidebar.tap();
    await activityView.tap();
    await expect(picker).toBeVisible();
    await projectsView.tap();
    const workflows = screen.getByRole("button", "Workflows", { exact: true });
    await expect(workflows).toBeHidden();
    await fieldpane.open("/settings/labs");
    await expect(
      screen.getByLabel("Boring sidebar (group by project)", { exact: true }),
    ).toBeChecked();
    const workflowSetting = screen.getByLabel("Workflows", { exact: true });
    await workflowSetting.tap();
    await expect(workflowSetting).toBeChecked();
    await browser.keyboard.press("Escape");
    await workflows.tap();
    await expect(workflows).toHaveAttribute("aria-current", "page");
    await fieldpane.open(current);
    await screen.getByRole("button", "Collapse all folders").tap();
    await expect(folder).toHaveAttribute("aria-expanded", "false");
    await screen.getByRole("button", "Expand all folders").press("Enter");
    await expect(folder).toHaveAttribute("aria-expanded", "true");
    await app.screenshot("project-folders");
    await resize.press("Home");
    await app.screenshot("minimum-width");

    await browser.setViewport({ width: 390, height: 740 });
    await browser.emulateMedia({ colorScheme: "dark" });
    await expect(projectsView).toBeHidden();
    await toggleSidebar.tap();
    await activityView.tap();
    await expect(folder).toBeHidden();
    await projectsView.tap();
    await expect(folder).toBeVisible();
    await picker.tap();
    await screen.getByRole("option", /Design system/).tap();
    await screen.getByRole("combobox", "Projects: Design system").waitFor();
    await app.screenshot("narrow-project-filter");
    await usage.tap();
    await expect(usageSummary).toBeVisible();
    await usageSummary.getByRole("button", "Open usage").tap();
    await expect(usageHeading).toBeVisible();
    await expect(picker).toBeHidden();
    await toggleSidebar.tap();

    await searchButton.tap();
    await expect(search).toBeFocused();
    await search.fill("palette");
    await searchButton.tap();
    await expect(search).toBeHidden();
    await searchButton.tap();
    await expect(search).toHaveValue("");
    await search.press("Escape");
    await expect(searchButton).toBeFocused();
    await screen.getByRole("button", "Show all projects", { exact: true }).tap();
    await expect(picker).toBeVisible();
    await home.tap();
    await expect(picker).toBeHidden();
  },
);
