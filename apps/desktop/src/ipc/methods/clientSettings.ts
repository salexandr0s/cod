import { ClientSettingsSchema } from "@fieldpane/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { PetActivitySchema, PetThreads } from "@fieldpane/contracts/settings";
import { configurePetOverlay, setPetActivity, setPetThreads } from "../../pets/PetOverlay.ts";
import { applyLanguage } from "../../i18n/messages.ts";
import * as DesktopClientSettings from "../../settings/DesktopClientSettings.ts";
import * as DesktopSnapShot from "../../snapShot/DesktopSnapShot.ts";
import * as IpcChannels from "../channels.ts";
import * as DesktopIpc from "../DesktopIpc.ts";

export const getClientSettings = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.GET_CLIENT_SETTINGS_CHANNEL,
  payload: Schema.Void,
  result: Schema.NullOr(ClientSettingsSchema),
  handler: Effect.fn("desktop.ipc.clientSettings.get")(function* () {
    const clientSettings = yield* DesktopClientSettings.DesktopClientSettings;
    const settings = Option.getOrNull(yield* clientSettings.get);
    configurePetOverlay(settings);
    return settings;
  }),
});

export const setClientSettings = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.SET_CLIENT_SETTINGS_CHANNEL,
  payload: ClientSettingsSchema,
  result: Schema.Void,
  handler: Effect.fn("desktop.ipc.clientSettings.set")(function* (settings) {
    const clientSettings = yield* DesktopClientSettings.DesktopClientSettings;
    const snapShot = yield* DesktopSnapShot.DesktopSnapShot;
    yield* clientSettings.set(settings);
    yield* snapShot.configure(settings);
    yield* applyLanguage(settings.language);
    configurePetOverlay(settings);
  }),
});

export const updatePetActivity = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.SET_PET_ACTIVITY_CHANNEL,
  payload: PetActivitySchema,
  result: Schema.Void,
  handler: (activity) => Effect.sync(() => setPetActivity(activity)),
});

export const updatePetThreads = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.SET_PET_THREADS_CHANNEL,
  payload: Schema.NullOr(PetThreads),
  result: Schema.Void,
  handler: (threads) => Effect.sync(() => setPetThreads(threads)),
});
