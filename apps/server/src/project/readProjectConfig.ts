import { FIELDPANE_PROJECT_FILE_NAME, LEGACY_PROJECT_FILE_NAME } from "@fieldpane/contracts";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";

export function readProjectConfig(fs: FileSystem.FileSystem, root: string) {
  return fs.readFileString(`${root}/${FIELDPANE_PROJECT_FILE_NAME}`).pipe(
    Effect.catchIf(
      (error) => error.reason._tag === "NotFound",
      () => fs.readFileString(`${root}/${LEGACY_PROJECT_FILE_NAME}`),
    ),
  );
}
