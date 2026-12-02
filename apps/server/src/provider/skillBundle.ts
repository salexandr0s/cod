// @effect-diagnostics nodeBuiltinImport:off -- Bundle publication needs lstat and dirents to distinguish real directories from links before atomic rename.
import { parse as parseYaml } from "yaml";
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { SkillCatalogKey, type SkillCatalogChange } from "@fieldpane/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const receipt = ".fieldpane-skill.json";
const maxFiles = 512;
export const maxBundleBytes = 8 * 1024 * 1024;
const File = Schema.Struct({ path: Schema.String, contents: Schema.String });
const Snapshot = Schema.Struct({ files: Schema.Array(File).check(Schema.isMaxLength(maxFiles)) });
const Receipt = Schema.Struct({ ...SkillCatalogKey.fields, digest: Schema.String });
const decodeSnapshot = Schema.decodeUnknownOption(Snapshot);
const decodeMetadata = Schema.decodeUnknownOption(Schema.Struct({ description: Schema.String }));
const decodeReceipt = Schema.decodeOption(Schema.fromJsonString(Receipt));
export type SkillBundle = ReturnType<typeof readBundle>;

function safeSegment(value: string) {
  return (
    value.length > 0 &&
    value.length <= 240 &&
    !/[. ]$|[<>:"/\\|?*\p{Cc}]/u.test(value) &&
    !/^(?:\.git|\.fieldpane-skill\.json|con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value)
  );
}

function digestFiles(files: ReadonlyArray<typeof File.Type>) {
  const hash = NodeCrypto.createHash("sha256");
  for (const file of files.toSorted((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    hash.update(JSON.stringify([file.path, file.contents])).update("\n");
  }
  return hash.digest("hex");
}

export function readBundle(value: unknown) {
  const snapshot = decodeSnapshot(value);
  if (Option.isNone(snapshot)) throw new Error("The catalog returned an unsupported skill bundle.");
  const { files } = snapshot.value;
  const paths = new Set<string>();
  let bytes = 0;
  for (const file of files) {
    const normalized = file.path.normalize("NFC").toLowerCase();
    bytes += Buffer.byteLength(file.contents);
    if (
      bytes > maxBundleBytes ||
      file.path.length > 600 ||
      !file.path.split("/").every(safeSegment) ||
      paths.has(normalized) ||
      file.contents.includes("\0")
    ) {
      throw new Error("The skill contains an unsupported file or exceeds the download limit.");
    }
    paths.add(normalized);
  }
  for (const name of paths) {
    const segments = name.split("/");
    for (let depth = 1; depth < segments.length; depth++) {
      if (paths.has(segments.slice(0, depth).join("/")))
        throw new Error("A bundle path is both a file and a directory.");
    }
  }
  const markdown = files.find((file) => file.path === "SKILL.md")?.contents;
  if (!markdown || Buffer.byteLength(markdown) > 256 * 1024)
    throw new Error("The skill needs a readable SKILL.md under 256 KiB.");
  const frontmatter = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown)?.[1];
  const metadata: unknown = frontmatter ? parseYaml(frontmatter) : undefined;
  const description = decodeMetadata(metadata);
  return {
    files,
    digest: digestFiles(files),
    markdown,
    description: description._tag === "Some" ? description.value.description : "",
  };
}

const missing = (error: unknown) =>
  error instanceof Error && "code" in error && error.code === "ENOENT";
async function statOrMissing(location: string) {
  return NodeFSP.lstat(location).catch((error: unknown) => {
    if (!missing(error)) throw error;
    return undefined;
  });
}

async function skillRoot(workspace: string, directory: string, create: boolean) {
  let current = await NodeFSP.realpath(workspace);
  for (const component of directory.split("/")) {
    current = NodePath.join(current, component);
    if (create) await NodeFSP.mkdir(current, { recursive: true });
    const info = await statOrMissing(current);
    if (!info) return undefined;
    if (!info.isDirectory())
      throw new Error("The provider's skill directory must be a regular project directory.");
  }
  return current;
}

async function readReceipt(folder: string) {
  const location = NodePath.join(folder, receipt);
  const info = await statOrMissing(location);
  if (!info?.isFile() || info.size > 2048) return undefined;
  const value = await NodeFSP.readFile(location, "utf8");
  return decodeReceipt(value).pipe(Option.getOrUndefined);
}

export async function installedSkills(workspace: string, directory: string) {
  const root = await skillRoot(workspace, directory, false);
  const entries = [];
  if (root)
    for (const folder of await NodeFSP.readdir(root, { withFileTypes: true })) {
      if (!folder.isDirectory()) continue;
      const value = await readReceipt(NodePath.join(root, folder.name));
      if (value?.skillId === folder.name)
        entries.push({ source: value.source, skillId: value.skillId });
    }
  return entries;
}

async function localDigest(folder: string) {
  const files: Array<typeof File.Type> = [];
  let bytes = 0;
  async function walk(relative: string) {
    const entries = await NodeFSP.readdir(NodePath.join(folder, relative), { withFileTypes: true });
    if (relative && entries.length === 0) return false;
    for (const entry of entries) {
      const name = relative ? relative + "/" + entry.name : entry.name;
      if (name === receipt) continue;
      const location = NodePath.join(folder, name);
      if (!safeSegment(entry.name) || name.length > 600) return false;
      if (entry.isDirectory()) {
        if (!(await walk(name))) return false;
      } else {
        if (!entry.isFile() || files.length >= maxFiles) return false;
        bytes += (await NodeFSP.lstat(location)).size;
        if (bytes > maxBundleBytes) return false;
        const contents = await NodeFSP.readFile(location);
        const decoded = contents.toString("utf8");
        if (!contents.equals(Buffer.from(decoded))) return false;
        files.push({ path: name, contents: decoded });
      }
    }
    return true;
  }
  return (await walk("")) ? digestFiles(files) : undefined;
}

export async function changeSkill(
  workspace: string,
  directory: string,
  input: SkillCatalogChange,
  bundle?: SkillBundle,
) {
  if (input.action === "install" && bundle?.digest !== input.digest)
    throw new Error("The skill changed since preview. Reload the preview before installing.");
  if (!safeSegment(input.skillId)) throw new Error("Unsupported skill name.");
  const root = await skillRoot(workspace, directory, input.action === "install");
  if (!root) return;
  const target = NodePath.join(root, input.skillId);
  const info = await statOrMissing(target);
  if (input.action === "remove") {
    if (!info) return;
    const record = info.isDirectory() ? await readReceipt(target) : undefined;
    const keepFiles = new Error(
      "This skill has local changes or belongs to another source. Its files were kept.",
    );
    if (record?.source !== input.source || record.skillId !== input.skillId) throw keepFiles;
    const trash = await NodeFSP.mkdtemp(
      NodePath.join(NodePath.dirname(root), ".fieldpane-remove-"),
    );
    const moved = NodePath.join(trash, "skill");
    try {
      await NodeFSP.rename(target, moved);
      // Verify the directory we actually moved, even if an editor replaced the original path.
      const movedInfo = await NodeFSP.lstat(moved);
      const movedRecord = movedInfo.isDirectory() ? await readReceipt(moved) : undefined;
      if (
        movedRecord?.source !== record.source ||
        movedRecord.skillId !== record.skillId ||
        movedRecord.digest !== record.digest ||
        (await localDigest(moved)) !== record.digest
      )
        throw keepFiles;
    } catch (error) {
      if (await statOrMissing(moved)) {
        if (await statOrMissing(target))
          throw new Error(
            `The destination changed during removal. The original files were kept at ${moved}.`,
            { cause: error },
          );
        await NodeFSP.rename(moved, target);
      }
      await NodeFSP.rmdir(trash);
      throw error;
    }
    await NodeFSP.rm(trash, { recursive: true });
    return;
  }
  if (!bundle) throw new Error("The skill bundle is unavailable.");
  if (info) {
    const record = info.isDirectory() ? await readReceipt(target) : undefined;
    if (
      record?.source === input.source &&
      record.digest === input.digest &&
      record.skillId === input.skillId &&
      record.digest === (await localDigest(target))
    )
      return;
    throw new Error("A skill already exists at this destination. Its files were kept.");
  }
  const staging = await NodeFSP.mkdtemp(
    NodePath.join(NodePath.dirname(root), ".fieldpane-install-"),
  );
  try {
    for (const file of bundle.files) {
      const location = NodePath.join(staging, file.path);
      await NodeFSP.mkdir(NodePath.dirname(location), { recursive: true });
      await NodeFSP.writeFile(location, file.contents, { flag: "wx" });
    }
    await NodeFSP.writeFile(
      NodePath.join(staging, receipt),
      JSON.stringify({ source: input.source, skillId: input.skillId, digest: input.digest }),
      { flag: "wx" },
    );
    await NodeFSP.rename(staging, target);
  } finally {
    await NodeFSP.rm(staging, { recursive: true, force: true });
  }
}
