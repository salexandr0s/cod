/// <reference lib="dom" />
import { expect } from "e2e";
import { test, WEB } from "./fieldpane.ts";

test(
  "A chat pet watches the insertion point as the user edits",
  WEB,
  async ({ fieldpane, screen, browser, app }) => {
    const project = await fieldpane.project("Garden");
    const thread = await fieldpane.thread({
      project,
      title: "Seedlings",
      messages: ["Check the seedlings"],
    });
    await fieldpane.open("/settings/appearance");
    await screen.getByRole("button", "Luna & Spike", { exact: true }).tap();
    await fieldpane.open(thread);
    await expect(screen.getByRole("button", /^Luna & Spike · /)).toBeVisible();
    const editor = screen.getByTestId("composer-editor");
    await editor.tap();
    await editor.pressSequentially(
      "Please check the seedlings before moving them to the windowsill.",
    );
    const watchingCaret = () =>
      browser.evaluate(() => {
        const pet = document.querySelector<HTMLElement>(
          '[data-chat-composer-stack] button[aria-expanded] span[aria-hidden="true"].bg-no-repeat',
        );
        const selection = document.getSelection();
        if (!pet || !selection?.isCollapsed || !selection.rangeCount) return false;
        const rect = selection.getRangeAt(0).getBoundingClientRect();
        const bounds = pet.getBoundingClientRect();
        const direction = Math.atan2(
          rect.x - (bounds.x + bounds.width / 2),
          bounds.y + bounds.height / 2 - (rect.y + rect.height / 2),
        );
        const sector = (Math.round((direction * 8) / Math.PI) + 16) % 16;
        const row = -parseFloat(pet.style.backgroundPositionY) / pet.clientHeight;
        const column = Math.round((parseFloat(pet.style.backgroundPositionX) * 7) / 100);
        return (row - 9) * 8 + column === sector;
      });
    await expect.poll(watchingCaret).toBe(true);
    await app.screenshot("watching-end-of-draft");
    await editor.press("ControlOrMeta+a");
    await editor.press("ArrowLeft");
    await editor.press("ArrowRight");
    await editor.pressSequentially("s");
    await expect.poll(watchingCaret).toBe(true);
    await app.screenshot("watching-edit-near-start");
  },
);
