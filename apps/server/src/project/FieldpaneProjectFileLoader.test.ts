import * as NodeServices from "@effect/platform-node/NodeServices";
import { it, describe, expect } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import * as FieldpaneProjectFileLoader from "./FieldpaneProjectFileLoader.ts";

const layerTest = Layer.empty.pipe(
  Layer.provideMerge(FieldpaneProjectFileLoader.layer),
  Layer.provideMerge(NodeServices.layer),
);

const makeTempDir = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  return yield* fileSystem.makeTempDirectoryScoped({
    prefix: "fieldpane-project-file-",
  });
});

const writeProjectFile = Effect.fn("writeProjectFile")(function* (cwd: string, contents: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* fileSystem.writeFileString(path.join(cwd, "fieldpane.json"), contents).pipe(Effect.orDie);
});

it.layer(layerTest)("FieldpaneProjectFileLoader", (it) => {
  describe("load", () => {
    it.effect("loads a legacy project until the canonical file is created", () =>
      Effect.gen(function* () {
        const loader = yield* FieldpaneProjectFileLoader.FieldpaneProjectFileLoader;
        const cwd = yield* makeTempDir;
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        yield* fs.writeFileString(path.join(cwd, "cod3.json"), "{}");
        expect(Option.isSome(yield* loader.load(cwd))).toBe(true);
        yield* writeProjectFile(cwd, "{invalid");
        expect(Option.isNone(yield* loader.load(cwd))).toBe(true);
      }),
    );

    it.effect("returns none for malformed JSON without failing", () =>
      Effect.gen(function* () {
        const loader = yield* FieldpaneProjectFileLoader.FieldpaneProjectFileLoader;
        const cwd = yield* makeTempDir;
        yield* writeProjectFile(cwd, "{ not json");

        const loaded = yield* loader.load(cwd);

        expect(Option.isNone(loaded)).toBe(true);
      }),
    );
  });
});
