import { EnvironmentId, ProjectId } from "@fieldpane/contracts";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

const { Box, mock } = vi.hoisted(() => ({
  Box: ({ children }: { children?: ReactNode }) => children,
  mock: { change: vi.fn(), refresh: vi.fn(), writable: true, installed: false },
}));

vi.mock("react-native", () => ({
  View: Box,
  Keyboard: { dismiss: vi.fn() },
  Pressable: ({ children, onPress }: { children: ReactNode; onPress: () => void }) => (
    <button onClick={onPress}>{children}</button>
  ),
}));
vi.mock("../../components/ui/AppText", () => ({
  AppText: Box,
  AppTextInput: ({ onChangeText }: { onChangeText: (q: string) => void }) => (
    <input onInput={(e) => onChangeText(e.currentTarget.value)} />
  ),
}));
vi.mock("../../components/ui/Button", () => ({
  Button: ({
    label,
    onPress,
    disabled,
  }: {
    label: string;
    onPress: () => void;
    disabled?: boolean;
  }) => (
    <button disabled={disabled} onClick={onPress}>
      {label}
    </button>
  ),
}));
vi.mock("../../components/ui/ListActionRow", () => ({
  ListActionRow: ({ label, onPress }: { label: string; onPress: () => void }) => (
    <button onClick={onPress}>{label}</button>
  ),
}));
vi.mock("../../components/ui/Sheet", () => ({ Sheet: Box }));
vi.mock("../../components/ui/AppSymbol", () => ({ SymbolView: () => null }));
vi.mock("../../components/ui/ScreenScrollView", () => ({
  ScreenScrollView: ({ children, className }: { children: ReactNode; className?: string }) =>
    className === "hidden" ? null : children,
}));
vi.mock("../../components/ui/SegmentedControl", () => ({
  SegmentedControl: ({
    options,
    onSelect,
  }: {
    options: readonly { value: string; label: string }[];
    onSelect: (value: string) => void;
  }) =>
    options.map((option) => (
      <button key={option.value} onClick={() => onSelect(option.value)}>
        {option.label}
      </button>
    )),
}));
vi.mock("../../components/ui/Menu", () => ({ Menu: Box }));
vi.mock("./components/SettingsSection", () => ({ SettingsSection: Box }));
vi.mock("../files/FileMarkdownPreview", () => ({
  useMarkdownPreviewStyles: () => ({ nativeTextStyle: {} }),
}));
vi.mock("../../native/SelectableMarkdownText", () => ({
  SelectableMarkdownText: ({ markdown }: { markdown: string }) => <article>{markdown}</article>,
}));
vi.mock("../../state/server", () => ({
  serverEnvironment: {
    configValueAtom: () => "config",
    skillCatalogSearch: () => "search",
    skillCatalogPreview: () => "preview",
    skillCatalogInstalled: () => "installed",
    skillCatalogChange: { permissionAtom: () => "write" },
    refreshProviders: "refresh",
  },
}));
vi.mock("@effect/atom-react", () => ({
  useAtomValue: (atom: string) =>
    atom === "write"
      ? mock.writable
      : {
          environment: { capabilities: { skillCatalog: true } },
          settings: {
            providerInstances: {
              "my-claude": { driver: "claudeAgent", enabled: true, config: {} },
            },
            projectSettingsOverrides: {},
          },
          providers: [
            {
              instanceId: "my-claude",
              driver: "claudeAgent",
              displayName: "Work Claude",
              enabled: true,
            },
          ],
        },
}));
vi.mock("../../state/query", async () => {
  const { useReducer } = await import("react");
  return {
    useEnvironmentQuery: (key: string | null) => {
      const [, refresh] = useReducer((n) => n + 1, 0);
      const skill = { source: "acme/docs", skillId: "review", name: "review", installs: 3 };
      const data =
        key === "search"
          ? [skill]
          : key === "installed"
            ? mock.installed
              ? [skill]
              : []
            : key === "preview"
              ? {
                  description: "Check documentation.",
                  markdown: "# Procedure",
                  files: ["SKILL.md"],
                  digest: "a".repeat(64),
                }
              : null;
      return { data, error: null, refresh };
    },
  };
});
vi.mock("../../state/use-atom-command", () => ({
  useAtomCommand: (cmd: unknown) => (cmd === "refresh" ? mock.refresh : mock.change),
}));

import { ProjectSkillCatalog } from "./ProjectSkillCatalog";

it("previews with read access and routes installation and removal to the selected checkout and provider", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  const member = {
    environmentId: EnvironmentId.make("remote"),
    id: ProjectId.make("docs"),
    workspaceRoot: "/work/docs",
  };
  const render = () =>
    act(() =>
      root.render(
        <ProjectSkillCatalog key={String(mock.writable)} member={member} label="Skills" />,
      ),
    );
  const button = (text: string) => {
    const result = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes(text),
    );
    if (!result) throw new Error("Missing button: " + text);
    return result;
  };
  const click = async (text: string) =>
    act(async () => {
      button(text).click();
    });
  mock.installed = false;
  mock.writable = false;
  mock.change.mockImplementation(async ({ input }) => {
    mock.installed = input.action === "install";
    return { _tag: "Success" };
  });
  async function findSkill() {
    render();
    await click("Discover skills");
    const input = container.querySelector("input")!;
    act(() => {
      input.value = "review";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("Search");
    await click("acme/docs");
  }
  try {
    await findSkill();
    expect(container.querySelector("article")?.textContent).toBe("# Procedure");
    expect(button("Install skill").disabled).toBe(true);
    await click("Included files");
    expect(container.textContent).toContain("SKILL.md");
    await click("Instructions");
    expect(container.querySelector("article")?.textContent).toBe("# Procedure");
    mock.writable = true;
    await findSkill();
    await click("Install skill");
    const destination = {
      projectId: member.id,
      instanceId: "my-claude",
      source: "acme/docs",
      skillId: "review",
    };
    expect(mock.change).toHaveBeenLastCalledWith({
      environmentId: member.environmentId,
      input: { ...destination, action: "install", digest: "a".repeat(64) },
    });
    await click("Search results");
    await click("Installed skills");
    await click("acme/docs");
    await click("Remove skill");
    expect(mock.change).toHaveBeenLastCalledWith({
      environmentId: member.environmentId,
      input: { ...destination, action: "remove" },
    });
    expect(button("Install skill").disabled).toBe(false);
  } finally {
    act(() => root.unmount());
  }
});
