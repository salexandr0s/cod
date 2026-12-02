import { FIELDPANE_MARK_PATH, FIELDPANE_MARK_VIEW_BOX } from "@fieldpane/shared/fieldpaneMark";
import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function FieldpaneIcon(props: {
  readonly size: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  return (
    <Svg
      accessibilityLabel="Fieldpane"
      height={props.size}
      width={props.size}
      viewBox={FIELDPANE_MARK_VIEW_BOX}
    >
      <ThemedPath
        d={FIELDPANE_MARK_PATH}
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
