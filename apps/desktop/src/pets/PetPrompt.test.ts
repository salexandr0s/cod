// @effect-diagnostics nodeBuiltinImport:off - Exercise the actual private file handoff used across processes.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeOS from "node:os";
import * as NodeCrypto from "node:crypto";
import { expect, it } from "vite-plus/test";
import { petPromptSwitch, readPetPrompt } from "./PetPrompt.ts";

it("accepts only a locally staged prompt once", () => {
  const profile = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "pet-handoff-"));
  const id = NodeCrypto.randomUUID(),
    dir = NodePath.join(profile, "pet-companion");
  try {
    NodeFS.mkdirSync(dir);
    NodeFS.writeFileSync(NodePath.join(dir, "prompt-" + id), "Compare the two plans");
    expect(readPetPrompt(profile, petPromptSwitch + "../prompt-" + id)).toBeNull();
    expect(readPetPrompt(profile, "fieldpane://new?prompt=external")).toBeNull();
    expect(readPetPrompt(profile, petPromptSwitch + id)).toEqual({
      kind: "petPrompt",
      prompt: "Compare the two plans",
    });
    expect(readPetPrompt(profile, petPromptSwitch + id)).toBeNull();
  } finally {
    NodeFS.rmSync(profile, { recursive: true, force: true });
  }
});
