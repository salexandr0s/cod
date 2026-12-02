import duo from "./luna-and-spike-motion.png";
import as from "./as-motion.png";

export function petArtwork(pet: { id: string; imageUrl?: string }) {
  if (pet.id === "as") return as;
  if (pet.id === "luna-and-spike") return duo;
  return pet.imageUrl ?? "";
}
