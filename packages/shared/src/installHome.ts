// @effect-diagnostics nodeBuiltinImport:off -- Electron needs the profile before its asynchronous runtime starts.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

export function defaultInstallHome(
  homeDirectory: string,
  joinPath = NodePath.join,
  exists = NodeFS.existsSync,
) {
  const current = joinPath(homeDirectory, ".fieldpane");
  const previous = joinPath(homeDirectory, ".cod3");
  return !exists(current) && exists(previous) ? previous : current;
}
