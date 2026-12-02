import { useEffect, useRef } from "react";
import { petArtwork } from "../../../../../assets/pets/artwork";
import {
  attachPetMotion,
  firstPetFrame,
  petPaths,
  petState,
  type DisplayPet,
  type PetActivity,
} from "@fieldpane/client-runtime/pets";

export function PetSprite({
  pet,
  size = 48,
  activity = "idle",
  animated = false,
}: {
  pet: DisplayPet;
  size?: number;
  activity?: PetActivity;
  animated?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const rows = "rows" in pet ? pet.rows : 0;
  const galleryUrl = "imageUrl" in pet ? pet.imageUrl : undefined;
  // oxlint-disable-next-line fieldpane/no-unreasoned-state-sync -- Connect the visible sprite to pointer, visibility and OS motion changes.
  useEffect(() => {
    if (!animated || !ref.current) return;
    const stack = ref.current.closest("[data-chat-composer-stack]");
    const getComposer = stack
      ? () => stack.querySelector<HTMLElement>('[data-testid="composer-editor"]')
      : undefined;
    return attachPetMotion(ref.current, activity, rows, false, galleryUrl, getComposer).dispose;
  }, [activity, animated, rows, galleryUrl]);
  const width = rows ? (size * 192) / 208 : size;
  return (
    <span
      aria-hidden="true"
      ref={ref}
      className="block shrink-0 origin-bottom bg-no-repeat"
      style={{
        width,
        height: size,
        ...("rows" in pet
          ? {
              backgroundImage: `url("${petArtwork(pet)}")`,
              backgroundSize: `${width * 8}px auto`,
              backgroundPositionY: -size * firstPetFrame(petState[activity]).row,
            }
          : {}),
      }}
    >
      {"pixels" in pet && (
        <svg width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges">
          {petPaths(pet.pixels).map(({ fill, d }) => (
            <path key={fill} fill={fill} d={d} />
          ))}
        </svg>
      )}
    </span>
  );
}
