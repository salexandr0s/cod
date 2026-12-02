import { page, userEvent } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../test/render";
import "~/index.css";

vi.mock(import("../env"), () => ({ isElectron: true }));

vi.mock(import("../state/server"), async (original) => {
  const actual = await original();
  const { Atom } = await import("effect/reactivity");
  const { compileResolvedKeybindingsConfig } = await import("@fieldpane/shared/keybindings");
  const keybindings = compileResolvedKeybindingsConfig([
    { key: "mod+b", command: "sidebar.toggle", when: "!terminalFocus" },
  ]);
  return { ...actual, primaryServerKeybindingsAtom: Atom.make(keybindings) };
});
// The thread list needs live environments; the shortcut lives in the shell around it.
vi.mock(import("./Sidebar"), async () => {
  const { SidebarChromeHeader } = await import("./sidebar/SidebarChrome");
  return { default: () => <SidebarChromeHeader isElectron environment={null} /> };
});

import { AppSidebarLayout } from "./AppSidebarLayout";
import { WorkspacePageHeader } from "./WorkspacePageHeader";

describe("sidebar toggle shortcut", () => {
  it("leaves the key to a focused terminal when its rule excludes terminalFocus", async () => {
    await page.viewport(1280, 800);
    using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    await using screen = await render(
      <AppSidebarLayout>
        <div data-terminal-owner="drawer">
          <textarea aria-label="Terminal input" />
        </div>
        <button type="button">Outside</button>
      </AppSidebarLayout>,
    );
    const wrapper = screen.container.querySelector('[data-slot="sidebar-wrapper"]')!;

    await userEvent.click(screen.getByRole("textbox", { name: "Terminal input" }));
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(wrapper.getAttribute("data-sidebar-state")).toBe("expanded");

    await userEvent.click(screen.getByRole("button", { name: "Outside" }));
    await userEvent.keyboard("{Control>}b{/Control}");
    await vi.waitFor(() => expect(wrapper.getAttribute("data-sidebar-state")).toBe("collapsed"));
  });
});

it("keeps the collapsed macOS titlebar controls clear of the page title", async () => {
  await page.viewport(1280, 800);
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  localStorage.setItem("chat_thread_sidebar_open", "false");
  await using screen = await render(
    <AppSidebarLayout>
      <WorkspacePageHeader electron>
        <h1>Workspace</h1>
      </WorkspacePageHeader>
    </AppSidebarLayout>,
  );
  localStorage.removeItem("chat_thread_sidebar_open");
  const toggle = screen.getByRole("button", { name: "Toggle main sidebar" });
  await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
  const back = screen.getByRole("button", { name: "Go back" });
  const forward = screen.getByRole("button", { name: "Go forward" });
  const title = screen.getByRole("heading", { name: "Workspace" });
  await vi.waitFor(() => {
    const toggleBox = toggle.element().getBoundingClientRect();
    const backBox = back.element().getBoundingClientRect();
    const forwardBox = forward.element().getBoundingClientRect();
    expect(toggleBox.left).toBeGreaterThanOrEqual(90);
    expect(backBox.left).toBeGreaterThan(toggleBox.right);
    expect(forwardBox.left).toBeGreaterThan(backBox.right);
    expect(title.element().getBoundingClientRect().left).toBeGreaterThan(forwardBox.right);
  });
});
