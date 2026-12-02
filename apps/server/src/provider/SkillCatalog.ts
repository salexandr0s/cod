import {
  SkillCatalogEntry,
  SkillCatalogError,
  SkillCatalogKey,
  projectSkillDirectory,
  resolveProjectProviderInstanceEnabled,
  type SkillCatalogChange,
  type SkillCatalogPreview,
  type SkillCatalogTarget,
  type SkillCatalogQuery,
} from "@fieldpane/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { FetchHttpClient, HttpClient } from "effect/http";
import * as Semaphore from "effect/Semaphore";
import * as Settings from "../serverSettings.ts";
import * as ProjectService from "../project/ProjectService.ts";
import * as ProviderInstanceRegistry from "./ProviderInstanceRegistry.ts";
import { changeSkill, installedSkills, maxBundleBytes, readBundle } from "./skillBundle.ts";

type Operation<A> = Effect.Effect<A, SkillCatalogError>;
export class SkillCatalog extends Context.Service<
  SkillCatalog,
  {
    readonly search: (
      input: typeof SkillCatalogQuery.Type,
    ) => Operation<ReadonlyArray<typeof SkillCatalogEntry.Type>>;
    readonly preview: (input: SkillCatalogKey) => Operation<typeof SkillCatalogPreview.Type>;
    readonly installed: (input: SkillCatalogTarget) => Operation<ReadonlyArray<SkillCatalogKey>>;
    readonly change: (
      input: SkillCatalogChange,
      authorize?: Effect.Effect<void, SkillCatalogError>,
    ) => Operation<void>;
  }
>()("fieldpane/provider/SkillCatalog") {}

const decodeJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown));
const decodeSearch = Schema.decodeUnknownEffect(
  Schema.Struct({ skills: Schema.Array(Schema.Unknown) }),
);
const decodeEntry = Schema.decodeUnknownOption(SkillCatalogEntry);
const failure = (cause: unknown) =>
  new SkillCatalogError({
    message: cause instanceof Error ? cause.message : "The skill catalog request failed.",
  });
const make = Effect.gen(function* () {
  const client = yield* HttpClient.HttpClient;
  const download = Effect.fn("SkillCatalog.download")(
    function* (pathname: string, maxBytes: number) {
      const response = yield* client.get("https://www.skills.sh" + pathname);
      if (response.status !== 200)
        return yield* new SkillCatalogError({
          message:
            response.status === 404
              ? "This skill has no downloadable snapshot on skills.sh."
              : `skills.sh returned HTTP ${response.status}. Try again later.`,
        });
      const chunks: Uint8Array[] = [];
      let size = 0;
      yield* Stream.runForEach(response.stream, (chunk) => {
        size += chunk.byteLength;
        if (size > maxBytes)
          return Effect.fail(
            new SkillCatalogError({ message: "The skill exceeds the download limit." }),
          );
        chunks.push(chunk);
        return Effect.void;
      });
      return yield* decodeJson(Buffer.concat(chunks).toString("utf8")).pipe(
        Effect.mapError(
          () => new SkillCatalogError({ message: "The catalog returned an invalid response." }),
        ),
      );
    },
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
    Effect.timeout("20 seconds"),
    Effect.mapError(failure),
  );
  const settings = yield* Settings.ServerSettingsService;
  const projects = yield* ProjectService.ProjectService;
  const instances = yield* ProviderInstanceRegistry.ProviderInstanceRegistry;
  const lock = yield* Semaphore.make(1);
  const target = Effect.fn("SkillCatalog.target")(function* (input: SkillCatalogTarget) {
    const project = yield* projects.getById(input.projectId).pipe(Effect.mapError(failure));
    const instance = yield* instances.getInstance(input.instanceId);
    const directory = instance && projectSkillDirectory(instance.driverKind);
    const enabled = resolveProjectProviderInstanceEnabled(
      yield* settings.getSettings.pipe(Effect.mapError(failure)),
      input.projectId,
      input.instanceId,
    );
    if (project._tag === "None" || !enabled || !directory)
      return yield* new SkillCatalogError({
        message: "The project or provider is unavailable for skill installation.",
      });
    return { workspace: project.value.workspaceRoot, directory };
  });
  const bundle = Effect.fn("SkillCatalog.bundle")(function* ({ source, skillId }: SkillCatalogKey) {
    const value = yield* download(
      "/api/download/" + [...source.split("/"), skillId].map(encodeURIComponent).join("/"),
      maxBundleBytes,
    );
    return yield* Effect.try({ try: () => readBundle(value), catch: failure });
  });
  const search = Effect.fn("SkillCatalog.search")(function* ({
    query,
  }: typeof SkillCatalogQuery.Type) {
    const value = yield* download(
      "/api/search?" + new URLSearchParams({ q: query, limit: "30" }),
      256 * 1024,
    );
    const { skills } = yield* decodeSearch(value).pipe(
      Effect.mapError(
        () =>
          new SkillCatalogError({ message: "The catalog returned an invalid search response." }),
      ),
    );
    return skills
      .flatMap((entry) => {
        const decoded = decodeEntry(entry);
        return decoded._tag === "Some" ? [decoded.value] : [];
      })
      .slice(0, 30);
  });
  const preview = Effect.fn("SkillCatalog.preview")(function* (key: SkillCatalogKey) {
    const data = yield* bundle(key);
    return {
      description: data.description,
      markdown: data.markdown,
      files: data.files.map((file) => file.path),
      digest: data.digest,
    };
  });
  const installed = Effect.fn("SkillCatalog.installed")(function* (input: SkillCatalogTarget) {
    const { workspace, directory } = yield* target(input);
    return yield* Effect.tryPromise({
      try: () => installedSkills(workspace, directory),
      catch: failure,
    });
  });
  const change = Effect.fn("SkillCatalog.change")(function* (
    input: SkillCatalogChange,
    authorize: Effect.Effect<void, SkillCatalogError> = Effect.void,
  ) {
    const data = input.action === "install" ? yield* bundle(input) : undefined;
    yield* Effect.gen(function* () {
      const { workspace, directory } = yield* target(input);
      yield* authorize;
      yield* Effect.tryPromise({
        try: () => changeSkill(workspace, directory, input, data),
        catch: failure,
      });
    }).pipe(Effect.uninterruptible, lock.withPermits(1));
  });
  return SkillCatalog.of({ search, preview, installed, change });
});
export const layer = Layer.effect(SkillCatalog, make);
