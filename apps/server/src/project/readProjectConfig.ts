import { FIELDPANE_PROJECT_FILE_NAME } from "@fieldpane/contracts";
import type * as FileSystem from "effect/FileSystem";

export function readProjectConfig(fs: FileSystem.FileSystem, root: string) {
  return fs.readFileString(`${root}/${FIELDPANE_PROJECT_FILE_NAME}`);
}
