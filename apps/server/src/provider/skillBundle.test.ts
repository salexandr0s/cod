// @effect-diagnostics nodeBuiltinImport:off -- Exercise real directory moves, links and receipts in an isolated checkout.
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { ProjectId, ProviderInstanceId, projectSkillDirectory } from "@fieldpane/contracts";
import { expect, it } from "vite-plus/test";
import { changeSkill, installedSkills, readBundle } from "./skillBundle.ts";

const key = { source: "example/skills", skillId: "review" };
const target = {
  projectId: ProjectId.make("demo"),
  instanceId: ProviderInstanceId.make("claudeAgent"),
  ...key,
};
const directory = projectSkillDirectory("claudeAgent")!;
const markdown = "---\nname: review\ndescription: Review a document.\n---\n# Review";
const snapshot = [
  { path: "SKILL.md", contents: markdown },
  { path: "references/example.txt", contents: "Example" },
];
const bundle = readBundle({ files: snapshot });
const install = { ...target, action: "install" as const, digest: bundle.digest };
const remove = { ...target, action: "remove" as const };

it("publishes the reviewed bundle, recognizes retries, and removes it offline", async () => {
  await using checkout = await NodeFSP.mkdtempDisposable(
    NodePath.join(NodeOS.tmpdir(), "catalog-"),
  );
  expect(await installedSkills(checkout.path, directory)).toEqual([]);
  expect(bundle.description).toBe("Review a document.");
  expect(readBundle({ files: snapshot.toReversed() }).digest).toBe(bundle.digest);
  await changeSkill(checkout.path, directory, install, bundle);
  await changeSkill(checkout.path, directory, install, bundle);
  expect(await installedSkills(checkout.path, directory)).toEqual([key]);
  expect(
    await NodeFSP.readFile(
      NodePath.join(checkout.path, directory, key.skillId, "references/example.txt"),
      "utf8",
    ),
  ).toBe("Example");
  await changeSkill(checkout.path, directory, remove);
  await changeSkill(checkout.path, directory, remove);
  expect(await installedSkills(checkout.path, directory)).toEqual([]);
});

it("preserves an existing folder, changed files, and installs from another publisher", async () => {
  await using checkout = await NodeFSP.mkdtempDisposable(
    NodePath.join(NodeOS.tmpdir(), "catalog-"),
  );
  const folder = NodePath.join(checkout.path, directory, key.skillId);
  await NodeFSP.mkdir(folder, { recursive: true });
  await expect(changeSkill(checkout.path, directory, install, bundle)).rejects.toThrow(
    "already exists",
  );
  await NodeFSP.rmdir(folder);
  await expect(
    changeSkill(checkout.path, directory, { ...install, digest: "0".repeat(64) }, bundle),
  ).rejects.toThrow("changed since preview");
  await changeSkill(checkout.path, directory, install, bundle);
  await expect(
    changeSkill(checkout.path, directory, { ...remove, source: "another/skills" }),
  ).rejects.toThrow("files were kept");
  await NodeFSP.mkdir(NodePath.join(folder, "local-notes"));
  await expect(changeSkill(checkout.path, directory, remove)).rejects.toThrow("local changes");
  await NodeFSP.rmdir(NodePath.join(folder, "local-notes"));
  await NodeFSP.writeFile(NodePath.join(folder, "references/example.txt"), "Local edits");
  await expect(changeSkill(checkout.path, directory, remove)).rejects.toThrow("local changes");
  expect(await NodeFSP.readFile(NodePath.join(folder, "references/example.txt"), "utf8")).toBe(
    "Local edits",
  );
});

it("rejects conflicting filenames, reserved names and non-relative bundle paths", () => {
  for (const name of [
    "skill.MD",
    "SKILL.MD/extra.txt",
    "references",
    "../notes",
    "C:\\notes",
    ".fieldpane-skill.json",
    "references/NUL.txt",
  ]) {
    expect(() => readBundle({ files: [...snapshot, { path: name, contents: "extra" }] })).toThrow();
  }
});

it("keeps writes inside the selected checkout when a provider directory is linked", async () => {
  await using checkout = await NodeFSP.mkdtempDisposable(
    NodePath.join(NodeOS.tmpdir(), "catalog-"),
  );
  await using other = await NodeFSP.mkdtempDisposable(NodePath.join(NodeOS.tmpdir(), "catalog-"));
  await NodeFSP.symlink(other.path, NodePath.join(checkout.path, ".claude"), "junction");
  await expect(changeSkill(checkout.path, directory, install, bundle)).rejects.toThrow(
    "regular project directory",
  );
  expect(await NodeFSP.readdir(other.path)).toEqual([]);
});
