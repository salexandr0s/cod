import { expect } from "e2e";

import { test, WEB } from "./fieldpane.ts";

test(
  "A seeded thread opens by its link and shows its history",
  WEB,
  async ({ fieldpane, app, screen }) => {
    const project = await fieldpane.project("demo");
    const thread = await fieldpane.thread({
      project,
      title: "Earlier work",
      messages: ["first", "second"],
    });
    await fieldpane.open(thread);

    await expect(screen.getByText("second fixture turn complete", { exact: false })).toBeVisible();
    await app.screenshot("thread");
  },
);
