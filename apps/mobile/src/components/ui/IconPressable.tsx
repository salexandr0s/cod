import type { ComponentProps, ReactNode } from "react";
import { Pressable } from "react-native";
import Animated from "react-native-reanimated";

import { useReduceMotionEnabled } from "../../lib/appState";

function PressedIcon({ pressed, children }: { pressed: boolean; children: ReactNode }) {
  const reduceMotion = useReduceMotionEnabled();
  return (
    <Animated.View
      style={{
        transform: [{ scale: pressed && !reduceMotion ? 0.94 : 1 }],
        transitionProperty: reduceMotion ? "none" : "transform",
        transitionDuration: reduceMotion ? 0 : pressed ? 80 : 140,
        transitionTimingFunction: "ease-out",
      }}
    >
      {children}
    </Animated.View>
  );
}

export function IconPressable({
  icon,
  children,
  ...props
}: Omit<ComponentProps<typeof Pressable>, "children"> & {
  readonly icon: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <Pressable {...props}>
      {icon == null
        ? children
        : ({ pressed }) => (
            <>
              <PressedIcon pressed={pressed && !props.disabled}>{icon}</PressedIcon>
              {children}
            </>
          )}
    </Pressable>
  );
}
