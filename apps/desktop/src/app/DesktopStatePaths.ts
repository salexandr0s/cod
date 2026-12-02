import { defaultInstallHome } from "@fieldpane/shared/installHome";
import * as Option from "effect/Option";

export type JoinPath = (first: string, ...segments: string[]) => string;

function normalizeConfiguredBaseDir(fieldpaneHome: Option.Option<string>): Option.Option<string> {
  if (Option.isNone(fieldpaneHome)) {
    return Option.none();
  }
  const trimmed = fieldpaneHome.value.trim();
  return trimmed.length > 0 ? Option.some(trimmed) : Option.none();
}

export function resolveDesktopBaseDir(input: {
  readonly homeDirectory: string;
  readonly joinPath: JoinPath;
  readonly fieldpaneHome: Option.Option<string>;
}): string {
  return Option.getOrElse(normalizeConfiguredBaseDir(input.fieldpaneHome), () =>
    defaultInstallHome(input.homeDirectory, input.joinPath),
  );
}

export function resolveDesktopStateDir(input: {
  readonly baseDir: string;
  readonly isDevelopment: boolean;
  readonly joinPath: JoinPath;
  readonly fieldpaneHome: Option.Option<string>;
}): string {
  const useDevSubdir =
    input.isDevelopment && Option.isNone(normalizeConfiguredBaseDir(input.fieldpaneHome));
  return input.joinPath(input.baseDir, useDevSubdir ? "dev" : "userdata");
}
