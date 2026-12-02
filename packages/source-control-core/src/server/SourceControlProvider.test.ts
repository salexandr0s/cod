import { assert, it } from "@effect/vitest";

import {
  repositoryPathFromRemoteUrl,
  transportSafeSourceControlErrorValue,
} from "./SourceControlProvider.ts";

it("removes URL credentials, query parameters, and fragments from error transport values", () => {
  assert.strictEqual(
    transportSafeSourceControlErrorValue(
      "https://user:secret@example.test/org/repo/pull/42?token=secret#discussion",
    ),
    "https://example.test/org/repo/pull/42",
  );
});

it.each([
  ["git@github.com:FieldpaneTools/fieldpane.git", "FieldpaneTools/fieldpane"],
  ["github.com:FieldpaneTools/fieldpane.git", "FieldpaneTools/fieldpane"],
  ["gitlab.com:FieldpaneTools/platform/fieldpane", "FieldpaneTools/platform/fieldpane"],
  ["https://github.com/FieldpaneTools/fieldpane.git", "FieldpaneTools/fieldpane"],
  ["https://github.com/FieldpaneTools/fieldpane.git?view=compact", "FieldpaneTools/fieldpane"],
  ["https://github.com/FieldpaneTools/fieldpane.git#section", "FieldpaneTools/fieldpane"],
  ["C:/repos/fieldpane", null],
])("reads the repository path of %s", (remoteUrl, expected) => {
  assert.strictEqual(repositoryPathFromRemoteUrl(remoteUrl), expected);
});
