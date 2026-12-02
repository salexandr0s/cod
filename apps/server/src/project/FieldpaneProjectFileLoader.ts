import { readProjectConfig } from "./readProjectConfig.ts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import { FIELDPANE_PROJECT_FILE_NAME, type FieldpaneProjectFile } from "@fieldpane/contracts";
import { FieldpaneProjectFileFromJson } from "@fieldpane/shared/fieldpaneProjectFile";

const decodeFieldpaneProjectFileJson = Schema.decodeEffect(FieldpaneProjectFileFromJson);

export class FieldpaneProjectFileLoadError extends Schema.TaggedError<FieldpaneProjectFileLoadError>()(
  "FieldpaneProjectFileLoadError",
  {
    operation: Schema.Literals(["read", "decode"]),
    workspaceRoot: Schema.String,
    filePath: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Failed to ${this.operation} ${FIELDPANE_PROJECT_FILE_NAME} at ${this.filePath}.`;
  }
}

export class FieldpaneProjectFileLoader extends Context.Service<
  FieldpaneProjectFileLoader,
  {
    /** Never fails; missing/unreadable/invalid files return none, with warnings for invalid files. */
    readonly load: (workspaceRoot: string) => Effect.Effect<Option.Option<FieldpaneProjectFile>>;
  }
>()("fieldpane/project/FieldpaneProjectFileLoader") {}

const logFieldpaneProjectFileLoadError = (error: FieldpaneProjectFileLoadError) =>
  Effect.logWarning(error).pipe(
    Effect.annotateLogs({
      operation: error.operation,
      workspaceRoot: error.workspaceRoot,
      filePath: error.filePath,
      errorTag: error._tag,
    }),
  );

/** @public */
export const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const load: FieldpaneProjectFileLoader["Service"]["load"] = Effect.fn(
    "FieldpaneProjectFileLoader.load",
  )(function* (workspaceRoot) {
    const filePath = path.join(workspaceRoot, FIELDPANE_PROJECT_FILE_NAME);
    const raw = yield* readProjectConfig(fileSystem, workspaceRoot).pipe(
      Effect.asSome,
      Effect.catchTags({
        PlatformError: (error) =>
          error.reason._tag === "NotFound"
            ? Effect.succeed(Option.none<string>())
            : logFieldpaneProjectFileLoadError(
                new FieldpaneProjectFileLoadError({
                  operation: "read",
                  workspaceRoot,
                  filePath,
                  cause: error,
                }),
              ).pipe(Effect.as(Option.none<string>())),
      }),
    );
    if (Option.isNone(raw)) {
      return Option.none<FieldpaneProjectFile>();
    }
    return yield* decodeFieldpaneProjectFileJson(raw.value).pipe(
      Effect.asSome,
      Effect.catchTags({
        SchemaError: (error) =>
          logFieldpaneProjectFileLoadError(
            new FieldpaneProjectFileLoadError({
              operation: "decode",
              workspaceRoot,
              filePath,
              cause: error,
            }),
          ).pipe(Effect.as(Option.none<FieldpaneProjectFile>())),
      }),
    );
  });

  return FieldpaneProjectFileLoader.of({ load });
});

export const layer = Layer.effect(FieldpaneProjectFileLoader, make);
