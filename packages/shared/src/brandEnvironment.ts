/** Services and shell profiles created by previous releases still export the old variable names. */
export function applyLegacyEnvironment(env: Record<string, string | undefined>): void {
  for (const key of Object.keys(env)) {
    if (key.startsWith("COD3_")) env["FIELDPANE_" + key.slice(5)] ??= env[key];
  }
}
