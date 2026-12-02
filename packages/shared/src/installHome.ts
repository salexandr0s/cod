import * as NodePath from "node:path";

export function defaultInstallHome(homeDirectory: string, joinPath = NodePath.join) {
  return joinPath(homeDirectory, ".fieldpane");
}
