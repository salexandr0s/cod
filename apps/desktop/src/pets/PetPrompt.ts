// @effect-diagnostics nodeBuiltinImport:off - A private, one-use file hands text between separately launched Electron processes.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import { PROMPT_LINK_MAX_PROMPT_LENGTH } from "@fieldpane/shared/promptLinks";

export const petPromptSwitch = "--fieldpane-pet-prompt=";

export function readPetPrompt(profile: string, arg: string) {
  if (!arg.startsWith(petPromptSwitch)) return null;
  const id = arg.slice(petPromptSwitch.length);
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id)) return null;
  const file = NodePath.join(profile, "pet-companion", `prompt-${id}`);
  try {
    const prompt = NodeFS.readFileSync(file, "utf8");
    NodeFS.unlinkSync(file);
    return prompt.trim() && prompt.length <= PROMPT_LINK_MAX_PROMPT_LENGTH
      ? { kind: "petPrompt" as const, prompt }
      : null;
  } catch {
    return null;
  }
}
