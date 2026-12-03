import { expect } from "e2e";
import { hostedPluginFixture } from "@fieldpane/provider-testing/hostedPluginFixture";
import { test, WEB } from "./fieldpane.ts";

test(
  "Connect a hosted plugin from a remote browser and manage its account",
  WEB,
  async ({ app, fieldpane, screen, browser }) => {
    await using service = await hostedPluginFixture();
    await fieldpane.open("/ai-config");
    const browse = screen.getByRole("button", "Plugins", { exact: true });
    await browse.waitFor({ timeout: 90_000 });
    await browse.tap();
    for (const name of ["Cloudflare", "Upstash", "Supabase", "Resend", "Vercel", "Notion"]) {
      await expect(screen.getByText(name, { exact: true }).first()).toBeVisible();
    }
    await app.screenshot("featured-plugins");
    await screen.getByRole("button", "Add by URL").tap();
    await screen.getByRole("textbox", "Server URL").fill(service.endpoint);
    await screen.getByRole("textbox", "Connection name").fill("Workspace testing");
    await screen.getByRole("button", "Connect", { exact: true }).tap();
    const consent = screen.getByRole("link", "Open sign-in page");
    await consent.waitFor();
    const url = await consent.getAttribute("href");
    if (!url) throw new Error("Missing OAuth authorization URL");
    await screen
      .getByRole("textbox", "Callback URL")
      .fill(service.consent(url, "Fixture workspace"));
    await screen.getByRole("button", "Finish sign-in").tap();
    await expect(screen.getByText("Workspace testing", { exact: true })).toBeVisible();
    await expect(screen.getByText(/Fixture workspace/)).toBeVisible();
    await screen.getByRole("button", "Manage", { exact: true }).tap();
    await screen.getByRole("switch", "Codex").tap();
    await screen.getByRole("textbox", "Connection name").fill("Work");
    await screen.getByRole("button", "Save changes").tap();
    await expect(screen.getByText("Work", { exact: true })).toBeVisible();
    await browser.setViewport({ width: 390, height: 740 });
    await app.screenshot("named-plugin-narrow");
    await screen.getByRole("button", "Manage", { exact: true }).tap();
    await expect(screen.getByRole("switch", "Codex")).not.toBeChecked();
    await screen.getByRole("button", "Disconnect", { exact: true }).tap();
    await screen.getByRole("button", "Confirm disconnect").tap();
    await expect(screen.getByText("Work", { exact: true })).not.toBeVisible();
    await expect(screen.getByText("Cloudflare", { exact: true })).toBeVisible();
  },
);
