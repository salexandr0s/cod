import { Atom } from "effect/reactivity";
import type { ScopedThreadRef } from "@fieldpane/contracts";
import { appAtomRegistry } from "~/rpc/atomRegistry";

export const reviewerDialogThreadAtom = Atom.make<ScopedThreadRef | null>(null).pipe(
  Atom.keepAlive,
);
export function showReviewerDialog(target: ScopedThreadRef | null) {
  appAtomRegistry.set(reviewerDialogThreadAtom, target);
}
