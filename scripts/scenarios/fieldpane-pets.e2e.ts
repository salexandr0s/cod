import { expect } from "e2e";
import { test, WEB } from "./fieldpane.ts";

test(
  "Choose, draw, and bring back a chat pet",
  WEB,
  async ({ fieldpane, screen, app, browser }) => {
    const project = await fieldpane.project("Garden");
    const thread = await fieldpane.thread({
      project,
      title: "Check the seedlings",
      messages: ["Check the seedlings"],
    });
    await fieldpane.open("/settings/appearance");
    for (const name of ["Corgi", "Nimbus", "Luna & Spike", "ΑΣ"]) {
      await expect(screen.getByRole("button", name, { exact: true })).toBeVisible();
    }
    await screen.getByRole("button", "Luna & Spike", { exact: true }).tap();
    await fieldpane.open(thread);
    await screen.getByRole("button", /^Luna & Spike · /).tap();
    await app.screenshot("starter-pet");
    await fieldpane.open("/settings/appearance");
    await screen.getByRole("button", "Draw a pet").tap();
    await screen.getByRole("textbox", "Pet name").fill("Seed");
    await expect(screen.getByRole("button", "Save pet")).toBeDisabled();
    await screen.getByRole("button", "Leaf green", { exact: true }).tap();
    await screen.getByRole("button", /^Row 6, column 6,/).tap();
    await screen.getByRole("button", /^Row 6, column 7,/).tap();
    await screen.getByRole("button", "Save pet").tap();
    await expect(screen.getByRole("button", "Seed", { exact: true })).toBeVisible();
    await fieldpane.open(thread);
    const dock = screen.getByRole("button", /^Seed · /);
    await dock.tap();
    await expect(dock).toHaveAttribute("aria-expanded", "true");
    await fieldpane.open("/settings/appearance");
    await screen.getByRole("switch", "Show pet in chat").tap();
    await fieldpane.open(thread);
    await expect(dock).toHaveCount(0);
    await fieldpane.open("/settings/appearance");
    await screen.getByRole("switch", "Show pet in chat").tap();
    await fieldpane.open(thread);
    await expect(dock).toBeVisible();
    await browser.setViewport({ width: 390, height: 740 });
    await expect(dock).toBeVisible();
  },
);
