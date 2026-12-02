import {
  FIELDPANE_PROJECT_FILE_NAME,
  type EnvironmentId,
  type FieldpaneProjectFile,
  type FieldpaneProjectFileScript,
} from "@fieldpane/contracts";
import { parseFieldpaneProjectFile } from "@fieldpane/shared/fieldpaneProjectFile";

import { useProjectFileQuery } from "~/components/files/projectFilesQueryState";

const NO_SCRIPTS: ReadonlyArray<FieldpaneProjectFileScript> = [];

export interface FieldpaneProjectFileState {
  status: "loading" | "missing" | "invalid" | "valid";
  file: FieldpaneProjectFile | null;
  scripts: ReadonlyArray<FieldpaneProjectFileScript>;
}

export function useFieldpaneProjectFileState(
  environmentId: EnvironmentId,
  cwd: string | null,
): FieldpaneProjectFileState {
  const query = useProjectFileQuery(
    environmentId,
    cwd ?? "",
    FIELDPANE_PROJECT_FILE_NAME,
    cwd !== null,
  );
  const contents = query.data && !query.data.truncated ? query.data.contents : null;
  const isPending = query.isPending;
  if (contents === null) {
    return {
      status: isPending ? "loading" : "missing",
      file: null,
      scripts: NO_SCRIPTS,
    } as const;
  }
  const file = parseFieldpaneProjectFile(contents);
  if (file === null) {
    return { status: "invalid", file: null, scripts: NO_SCRIPTS } as const;
  }
  return { status: "valid", file, scripts: file.scripts ?? NO_SCRIPTS } as const;
}

export function useFieldpaneProjectFileScripts(
  environmentId: EnvironmentId,
  cwd: string | null,
): ReadonlyArray<FieldpaneProjectFileScript> {
  return useFieldpaneProjectFileState(environmentId, cwd).scripts;
}
