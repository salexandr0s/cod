import { expect } from "e2e";

import { test, WEB } from "./fieldpane.ts";

test(
  "Thread search finds an accented message by a short unaccented word",
  WEB,
  async ({ fieldpane, app, screen }) => {
    const project = await fieldpane.project("demo");
    const thread = await fieldpane.thread({ project, title: "Weekly notes", messages: ["Start"] });
    await fieldpane.thread({ project, title: "École fermée", messages: ["Schedule"] });
    await fieldpane.open(thread);

    // Search reads what the user wrote; messages the CLI sends count as an agent's.
    const composer = screen.getByRole("textbox");
    await composer.pressSequentially("École fermée à Lyon");
    await composer.press("Enter");
    await expect(screen.getByText("second fixture turn complete", { exact: false })).toBeVisible();

    await screen.getByRole("button", "Search threads", { exact: true }).tap();
    const search = screen.getByRole("combobox", "Search threads");
    await search.fill("fermée ec");
    const results = screen.getByRole("listbox", "Thread search results");
    await expect(results.getByRole("group", "In messages")).toContainText("École fermée");
    await search.press("ArrowDown");
    await expect(
      results.getByRole("group", "In messages").getByRole("option", /Weekly notes/),
    ).toHaveAttribute("aria-selected", "true");
    await app.screenshot("search");
    await search.press("Enter");
    await expect(screen.getByRole("searchbox", "Find in thread")).toBeVisible();
  },
);
