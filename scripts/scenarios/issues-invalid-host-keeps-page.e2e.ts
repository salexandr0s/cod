import { expect } from "e2e";

import { test, WEB } from "./fieldpane.ts";

test(
  "An invalid host filter keeps the Issues page open",
  WEB,
  async ({ fieldpane, app, browser }) => {
    await fieldpane.project("demo");
    await fieldpane.open("/issues?host=true");

    await app.screenshot("issues-invalid-host");
    await expect(browser.locator("h1")).toHaveText("Issues");
  },
);
