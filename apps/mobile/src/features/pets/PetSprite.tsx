import { useEffect, useState } from "react";
import { useIsFocused } from "@react-navigation/native";
import { Image, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { petArtwork } from "../../../../../assets/pets/artwork";
import {
  drawnPetPose,
  firstPetFrame,
  petPaths,
  petState,
  playPetMotion,
  type DisplayPet,
  type PetActivity,
} from "@fieldpane/client-runtime/pets";
import { useAppActive, useReduceMotionEnabled } from "../../lib/appState";

export function PetSprite({
  pet,
  size = 48,
  activity = "idle",
  animated = false,
  pressed = false,
}: {
  pet: DisplayPet;
  size?: number;
  activity?: PetActivity;
  animated?: boolean;
  pressed?: boolean;
}) {
  const state = pressed ? "jumping" : petState[activity];
  if (animated) return <MovingPet key={pet.id} pet={pet} state={state} size={size} />;
  return <Frame pet={pet} frame={firstPetFrame(state)} size={size} />;
}
function MovingPet({
  pet,
  state,
  size,
}: {
  pet: DisplayPet;
  state: Parameters<typeof playPetMotion>[0];
  size: number;
}) {
  const active = useAppActive(),
    reduced = useReduceMotionEnabled(),
    focused = useIsFocused();
  const playing = active && !reduced && focused;
  const [frame, setFrame] = useState(() => firstPetFrame(state));
  // oxlint-disable-next-line fieldpane/no-unreasoned-state-sync -- Subscribe while the native screen is visible and motion is enabled.
  useEffect(() => (playing ? playPetMotion(state, setFrame) : undefined), [playing, state]);
  return <Frame pet={pet} size={size} frame={playing ? frame : firstPetFrame(state)} />;
}
function Frame({
  pet,
  size,
  frame,
}: {
  pet: DisplayPet;
  size: number;
  frame: ReturnType<typeof firstPetFrame>;
}) {
  const width = (size * 192) / 208;
  const [remoteRows, setRemoteRows] = useState(9);
  if ("rows" in pet) {
    const asset = petArtwork(pet);
    const source = typeof asset === "string" ? { uri: asset } : asset;
    return (
      <View accessible={false} style={{ width, height: size, overflow: "hidden" }}>
        <Image
          accessible={false}
          source={source}
          resizeMode="stretch"
          fadeDuration={0}
          onLoad={
            pet.imageUrl
              ? ({ nativeEvent }) => {
                  const img = nativeEvent.source;
                  if (img.width > 0)
                    setRemoteRows(Math.round(((img.height / img.width) * 8 * 192) / 208));
                }
              : undefined
          }
          style={{
            position: "absolute",
            left: -frame.column * width,
            top: -frame.row * size,
            width: 8 * width,
            height: (pet.imageUrl ? remoteRows : pet.rows) * size,
          }}
        />
      </View>
    );
  }
  const pose = drawnPetPose(frame, size);
  return (
    <View style={{ transform: [{ translateY: pose.y }, { rotate: `${pose.tilt}deg` }] }}>
      <Svg accessible={false} width={size} height={size} viewBox="0 0 12 12">
        {petPaths(pet.pixels).map(({ fill, d }) => (
          <Path key={fill} fill={fill} d={d} />
        ))}
      </Svg>
    </View>
  );
}
