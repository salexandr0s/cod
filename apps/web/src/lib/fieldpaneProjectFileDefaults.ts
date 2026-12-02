import {
  FIELDPANE_PROJECT_FILE_NAME,
  type EnvironmentId,
  type ProjectReadFileResult,
  type FieldpaneProjectFile,
} from "@fieldpane/contracts";
import { parseFieldpaneProjectFile } from "@fieldpane/shared/fieldpaneProjectFile";
import { executeAtomQuery } from "@fieldpane/client-runtime/state/runtime";
import { AsyncResult } from "effect/reactivity";

import {
  getProjectFileQueryAtom,
  resolveProjectFileQueryData,
} from "~/components/files/projectFilesQueryState";
import { appAtomRegistry } from "~/rpc/atomRegistry";

function toFieldpaneProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
  result: ProjectReadFileResult | null,
): FieldpaneProjectFile | null {
  const data = resolveProjectFileQueryData(
    environmentId,
    workspaceRoot,
    FIELDPANE_PROJECT_FILE_NAME,
    result,
  );
  if (data === null || data.exists === false || data.truncated) return null;
  return parseFieldpaneProjectFile(data.contents);
}

export async function readFieldpaneProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
): Promise<FieldpaneProjectFile | null> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    getProjectFileQueryAtom(environmentId, workspaceRoot, FIELDPANE_PROJECT_FILE_NAME),
    { reportDefect: false, reportFailure: false },
  );
  return toFieldpaneProjectFile(
    environmentId,
    workspaceRoot,
    result._tag === "Success" ? result.value : null,
  );
}

/** The project's fieldpane.json from an earlier read, or `undefined` when none has loaded yet. */
export function peekFieldpaneProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
): FieldpaneProjectFile | null | undefined {
  const result = appAtomRegistry.get(
    getProjectFileQueryAtom(environmentId, workspaceRoot, FIELDPANE_PROJECT_FILE_NAME),
  );
  return AsyncResult.isSuccess(result)
    ? toFieldpaneProjectFile(environmentId, workspaceRoot, result.value)
    : undefined;
}
