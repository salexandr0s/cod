import { isElectron } from "../../env";
import { randomUUID } from "../../lib/utils";
import { useState } from "react";
import { useGT, useMessages } from "gt-react";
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
  MAX_CUSTOM_PETS,
  MAX_PET_NAME_LENGTH,
  PET_GRID_SIZE,
  type PetCharacter,
  type PetPreferences,
} from "@fieldpane/contracts/settings";
import { persistClientSettingsUpdate, useClientSettings } from "../../hooks/useSettings";
import { ensureLocalApi } from "../../localApi";
import { SettingsSection } from "../settings/settingsLayout";
import { useSearchableSetting } from "../settings/settingsSearch";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { PetSprite } from "./PetSprite";

type Draft = PetCharacter & { creating: boolean };

export function PetSettings() {
  const gt = useGT();
  const m = useMessages();
  const searchable = useSearchableSetting();
  const prefs = useClientSettings((settings) => settings.pets);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [search, setSearch] = useState("");
  const [ink, setInk] = useState(1);
  const [cursor, setCursor] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const pet = selectedPet(prefs);
  const custom = "pixels" in pet;
  async function change(update: (value: PetPreferences) => PetPreferences) {
    setSaving(true);
    setError(false);
    const saved = await persistClientSettingsUpdate((current) => ({
      ...current,
      pets: update(current.pets),
    })).then(
      () => true,
      () => false,
    );
    setError(!saved);
    setSaving(false);
    return saved;
  }
  function paint(index: number) {
    setDraft(
      (current) => current && { ...current, pixels: paintPixel(current.pixels, index, ink) },
    );
  }
  const brushColor = m(PET_COLORS[ink]![1]);
  return (
    <SettingsSection
      {...searchable("pets")}
      headerAction={
        <Switch
          aria-label={isElectron ? gt("Show desktop pet") : gt("Show pet in chat")}
          checked={prefs.enabled}
          disabled={saving}
          onCheckedChange={(enabled) => void change((current) => ({ ...current, enabled }))}
        />
      }
    >
      <div className="space-y-4 p-4 sm:px-5">
        <p className="text-sm text-muted-foreground">
          {isElectron
            ? gt(
                "Your pet stays on your desktop after you quit Fieldpane. Drag it to move it, start a chat with the pencil, or open chat activity with the bell.",
              )
            : gt("Choose a companion to perch above your composer, or draw your own.")}
        </p>
        <Input
          aria-label={gt("Search pets")}
          placeholder={gt("Search pets")}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
        />
        <div className="flex flex-wrap gap-2">
          {visiblePets(prefs, search).map((item) => (
            <button
              type="button"
              key={item.id}
              aria-label={item.name}
              aria-pressed={prefs.enabled && item.id === pet.id}
              disabled={saving || draft !== null}
              onClick={() =>
                void change((current) => ({ ...current, enabled: true, selectedId: item.id }))
              }
              className="flex w-24 flex-col items-center gap-2 rounded-xl border border-border bg-muted/25 px-2 py-3 hover:bg-accent focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-primary/10"
            >
              <PetSprite pet={item} size={44} />
              <span className="w-full truncate text-center text-xs font-medium">{item.name}</span>
              {"creator" in item && (
                <span className="w-full truncate text-3xs text-muted-foreground">
                  {item.creator}
                </span>
              )}
            </button>
          ))}
        </div>
        {draft ? (
          <div className="flex flex-col items-start gap-3">
            <Input
              aria-label={gt("Pet name")}
              placeholder={gt("Pet name")}
              maxLength={MAX_PET_NAME_LENGTH}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.currentTarget.value })}
            />
            <div
              className="grid w-full max-w-72 touch-none select-none grid-cols-12 overflow-hidden rounded border border-border bg-muted"
              role="group"
              aria-label={gt("Pixel canvas")}
            >
              {Array.from(draft.pixels, (pixel, i) => (
                <button
                  key={i}
                  type="button"
                  tabIndex={i === cursor ? 0 : -1}
                  onFocus={() => setCursor(i)}
                  onKeyDown={(event) => {
                    const steps: Record<string, number> = {
                      ArrowLeft: -1,
                      ArrowRight: 1,
                      ArrowUp: -PET_GRID_SIZE,
                      ArrowDown: PET_GRID_SIZE,
                    };
                    const step = steps[event.key];
                    if (step === undefined) return;
                    event.preventDefault();
                    const next = Math.max(0, Math.min(draft.pixels.length - 1, i + step));
                    const cell = event.currentTarget.parentElement?.children.item(next);
                    if (cell instanceof HTMLButtonElement) cell.focus();
                  }}
                  className="aspect-square cursor-crosshair border border-foreground/10 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring"
                  style={{ backgroundColor: PET_COLORS[parseInt(pixel, 16)]![0] }}
                  aria-label={gt("Row {row}, column {column}, {color}", {
                    row: Math.floor(i / PET_GRID_SIZE) + 1,
                    column: (i % PET_GRID_SIZE) + 1,
                    color: m(PET_COLORS[parseInt(pixel, 16)]![1]),
                  })}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    paint(i);
                  }}
                  onPointerEnter={(e) => {
                    if (e.buttons === 1) paint(i);
                  }}
                  onClick={(e) => {
                    if (e.detail === 0) paint(i);
                  }}
                />
              ))}
            </div>
            <div
              className="flex max-w-72 flex-wrap gap-1"
              role="group"
              aria-label={gt("Brush color")}
            >
              {PET_COLORS.map(([color, label], i) => (
                <button
                  key={color}
                  type="button"
                  aria-label={m(label)}
                  aria-pressed={i === ink}
                  className="grid size-8 place-items-center rounded-full border border-foreground/25 aria-pressed:ring-2 aria-pressed:ring-ring aria-pressed:ring-inset"
                  style={{ backgroundColor: color }}
                  onClick={() => setInk(i)}
                >
                  {i === 0 ? "×" : null}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">{brushColor}</span>
            <div className="flex gap-2">
              <Button
                disabled={saving || !draft.name.trim() || draft.pixels === BLANK_PET}
                onClick={async () => {
                  if (await change((current) => savePet(current, draft, draft.creating)))
                    setDraft(null);
                }}
              >
                {gt("Save pet")}
              </Button>
              <Button variant="ghost" disabled={saving} onClick={() => setDraft(null)}>
                {gt("Cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={saving || prefs.characters.length >= MAX_CUSTOM_PETS}
              onClick={() =>
                setDraft({ id: randomUUID(), name: "", pixels: BLANK_PET, creating: true })
              }
            >
              {gt("Draw a pet")}
            </Button>
            {custom && (
              <>
                <Button
                  variant="ghost"
                  disabled={saving}
                  onClick={() => setDraft({ ...pet, creating: false })}
                >
                  {gt("Edit pet")}
                </Button>
                <Button
                  variant="ghost-destructive"
                  disabled={saving}
                  onClick={async () => {
                    if (
                      await ensureLocalApi().dialogs.confirm(
                        gt("Delete {name}?", { name: pet.name }),
                        { variant: "destructive" },
                      )
                    )
                      await change((current) => removePet(current, pet.id));
                  }}
                >
                  {gt("Delete")}
                </Button>
              </>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive-foreground">
            {gt("Could not save your pet.")}
          </p>
        )}
      </div>
    </SettingsSection>
  );
}
