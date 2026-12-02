import { uuidv4 } from "../../lib/uuid";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { useGT, useMessages } from "gt-react-native";
import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import {
  BLANK_PET,
  paintPixel,
  PET_COLORS,
  removePet,
  savePet,
  selectedPet,
  visiblePets,
} from "@fieldpane/client-runtime/pets";
import {
  DEFAULT_PET_PREFERENCES,
  MAX_CUSTOM_PETS,
  MAX_PET_NAME_LENGTH,
  PET_GRID_SIZE,
  type PetCharacter,
  type PetPreferences,
} from "@fieldpane/contracts/settings";
import { Button } from "../../components/ui/Button";
import { AppText, AppTextInput } from "../../components/ui/AppText";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsSection } from "../settings/components/SettingsSection";
import { SettingsSwitchRow } from "../settings/components/SettingsSwitchRow";
import { PetSprite } from "./PetSprite";

type Draft = PetCharacter & { creating: boolean };

export function PetSettings() {
  const gt = useGT();
  const m = useMessages();
  const stored = useAtomValue(mobilePreferencesAtom);
  const save = useAtomCommand(saveMobilePreferences);
  const ready = AsyncResult.isSuccess(stored);
  const prefs = (ready && stored.value.pets) || DEFAULT_PET_PREFERENCES;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [search, setSearch] = useState("");
  const [ink, setInk] = useState(1);
  const [saving, setSaving] = useState(false);
  const pet = selectedPet(prefs);
  const custom = "pixels" in pet;
  async function change(update: (value: PetPreferences) => PetPreferences) {
    setSaving(true);
    const result = await save({
      transform: (current) => ({ pets: update(current.pets ?? DEFAULT_PET_PREFERENCES) }),
    });
    setSaving(false);
    return AsyncResult.isSuccess(result);
  }
  return (
    <SettingsSection title={gt("Pets")}>
      <SettingsSwitchRow
        label={gt("Show pet in chat")}
        subtitle={gt("Choose a companion to perch above your composer, or draw your own.")}
        value={prefs.enabled}
        disabled={!ready || saving}
        onValueChange={(enabled) => void change((current) => ({ ...current, enabled }))}
      />
      <View className="gap-4 p-4">
        <AppTextInput
          accessibilityLabel={gt("Search pets")}
          placeholder={gt("Search pets")}
          value={search}
          onChangeText={setSearch}
          className="rounded-lg border border-border px-3 py-2 text-foreground"
        />
        <View className="flex-row flex-wrap gap-2">
          {visiblePets(prefs, search).map((item) => {
            const picked = prefs.enabled && item.id === pet.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={item.name}
                accessibilityState={{ selected: picked, disabled: !ready || saving || !!draft }}
                disabled={!ready || saving || !!draft}
                onPress={() =>
                  void change((current) => ({ ...current, enabled: true, selectedId: item.id }))
                }
                className={`min-w-24 items-center gap-2 rounded-xl border px-2 py-3 ${picked ? "border-primary bg-secondary" : "border-border bg-surface"}`}
              >
                <PetSprite pet={item} size={44} />
                <AppText
                  numberOfLines={1}
                  className="text-xs font-fieldpane-medium text-foreground"
                >
                  {item.name}
                </AppText>
                {"creator" in item && (
                  <AppText numberOfLines={1} className="text-xs text-foreground-muted">
                    {item.creator}
                  </AppText>
                )}
              </Pressable>
            );
          })}
        </View>
        {draft ? (
          <>
            <AppTextInput
              accessibilityLabel={gt("Pet name")}
              placeholder={gt("Pet name")}
              maxLength={MAX_PET_NAME_LENGTH}
              value={draft.name}
              onChangeText={(name) => setDraft({ ...draft, name })}
              className="rounded-lg border border-border px-3 py-2 text-foreground"
            />
            <View className="w-full max-w-80 overflow-hidden rounded border border-border bg-secondary">
              {Array.from({ length: PET_GRID_SIZE }, (_, row) => (
                <View key={row} className="flex-row">
                  {Array.from({ length: PET_GRID_SIZE }, (_, col) => {
                    const i = row * PET_GRID_SIZE + col;
                    const color = PET_COLORS[parseInt(draft.pixels[i]!, 16)]!;
                    return (
                      <Pressable
                        key={col}
                        accessibilityRole="button"
                        accessibilityLabel={gt("Row {row}, column {column}, {color}", {
                          row: row + 1,
                          column: col + 1,
                          color: m(color[1]),
                        })}
                        onPress={() =>
                          setDraft(
                            (current) =>
                              current && { ...current, pixels: paintPixel(current.pixels, i, ink) },
                          )
                        }
                        style={{
                          backgroundColor: color[0],
                          borderEndWidth: col < PET_GRID_SIZE - 1 ? StyleSheet.hairlineWidth : 0,
                          borderBottomWidth: row < PET_GRID_SIZE - 1 ? StyleSheet.hairlineWidth : 0,
                        }}
                        className="aspect-square flex-1 border-border"
                      />
                    );
                  })}
                </View>
              ))}
            </View>
            <View className="flex-row flex-wrap gap-1">
              {PET_COLORS.map(([color, label], i) => (
                <Pressable
                  key={color}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ink === i }}
                  accessibilityLabel={m(label)}
                  onPress={() => setInk(i)}
                  style={{ width: 44, height: 44 }}
                  className={`items-center justify-center rounded-full border ${ink === i ? "border-primary" : "border-border"}`}
                >
                  <View
                    style={{ backgroundColor: color }}
                    className="size-7 items-center justify-center rounded-full"
                  >
                    {i === 0 && <AppText className="text-foreground">×</AppText>}
                  </View>
                </Pressable>
              ))}
            </View>
            <AppText className="text-xs text-foreground-muted">{m(PET_COLORS[ink]![1])}</AppText>
            <View className="flex-row flex-wrap gap-2">
              <Button
                tone="primary"
                label={gt("Save pet")}
                disabled={saving || !draft.name.trim() || draft.pixels === BLANK_PET}
                onPress={async () => {
                  if (await change((current) => savePet(current, draft, draft.creating)))
                    setDraft(null);
                }}
              />
              <Button label={gt("Cancel")} disabled={saving} onPress={() => setDraft(null)} />
            </View>
          </>
        ) : (
          <View className="flex-row flex-wrap gap-2">
            <Button
              label={gt("Draw a pet")}
              disabled={!ready || saving || prefs.characters.length >= MAX_CUSTOM_PETS}
              onPress={() =>
                setDraft({ id: uuidv4(), name: "", pixels: BLANK_PET, creating: true })
              }
            />
            {custom && (
              <>
                <Button
                  label={gt("Edit pet")}
                  disabled={saving}
                  onPress={() => setDraft({ ...pet, creating: false })}
                />
                <Button
                  tone="text"
                  label={gt("Delete")}
                  disabled={saving}
                  onPress={() =>
                    Alert.alert(gt("Delete {name}?", { name: pet.name }), undefined, [
                      { text: gt("Cancel"), style: "cancel" },
                      {
                        text: gt("Delete"),
                        style: "destructive",
                        onPress: () => void change((current) => removePet(current, pet.id)),
                      },
                    ])
                  }
                />
              </>
            )}
          </View>
        )}
      </View>
    </SettingsSection>
  );
}
