export function defaultInstallHome(
  homeDirectory: string,
  joinPath: (...parts: string[]) => string,
) {
  return joinPath(homeDirectory, ".fieldpane");
}
