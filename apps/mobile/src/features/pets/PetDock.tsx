import type { EnvironmentId, ThreadId } from "@fieldpane/contracts";
import { useVisibleThreadShells } from "../../state/entities";
import { useOpenLinkedThread } from "../threads/useOpenLinkedThread";
import { otherActivePetThreads, PET_ACTIVITY, selectedPet } from "@fieldpane/client-runtime/pets";
import type { PetPreferences } from "@fieldpane/contracts/settings";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useGT, useMessages } from "gt-react-native";
import { AppText } from "../../components/ui/AppText";
import { PetSprite } from "./PetSprite";

function OtherActiveThreads({
  environmentId,
  threadId,
}: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
}) {
  const shells = useVisibleThreadShells();
  const open = useOpenLinkedThread();
  const m = useMessages();
  return otherActivePetThreads(shells, environmentId, threadId).map((thread) => (
    <Pressable
      key={thread.id}
      accessibilityRole="button"
      className="min-h-11 justify-center rounded-2xl border border-border bg-surface px-3 py-1"
      onPress={() => open({ environmentId, threadId: thread.id })}
    >
      <AppText numberOfLines={1} className="text-xs font-fieldpane-semibold text-foreground">
        {thread.title}
      </AppText>
      <AppText className="text-xs text-foreground-muted">
        {m(PET_ACTIVITY[thread.activity].label)}
      </AppText>
    </Pressable>
  ));
}

export function PetDock({
  prefs,
  title,
  activity,
  environmentId,
  threadId,
}: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
  prefs: PetPreferences;
  title: string;
  activity: keyof typeof PET_ACTIVITY;
}) {
  const [pressed, setPressed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const gt = useGT();
  const m = useMessages();
  const pet = selectedPet(prefs);
  const status = m(PET_ACTIVITY[activity].label);
  return (
    <View pointerEvents="box-none" className="flex-row items-end gap-2 px-3">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={gt("{name} · {status}", { name: pet.name, status })}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        onPress={() => setExpanded(!expanded)}
        className="h-14 w-16 items-center justify-end"
      >
        <PetSprite pet={pet} activity={activity} pressed={pressed} animated />
        <View className="absolute end-0 top-0 rounded-full border border-border bg-surface px-1.5">
          <AppText className="text-xs font-fieldpane-semibold text-foreground">
            {PET_ACTIVITY[activity].mark}
          </AppText>
        </View>
      </Pressable>
      {expanded && (
        <View className="mb-1 shrink gap-1">
          <View className="gap-0.5 rounded-2xl border border-border bg-surface px-3 py-1">
            <AppText numberOfLines={1} className="text-xs font-fieldpane-semibold text-foreground">
              {title}
            </AppText>
            <AppText className="text-xs text-foreground-muted">{status}</AppText>
          </View>
          {activity !== "offline" && (
            <OtherActiveThreads environmentId={environmentId} threadId={threadId} />
          )}
        </View>
      )}
    </View>
  );
}
