import { FIELDPANE_MARK_PATH, FIELDPANE_MARK_VIEW_BOX } from "@fieldpane/shared/fieldpaneMark";
import type { SVGProps } from "react";

export function FieldpaneIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox={FIELDPANE_MARK_VIEW_BOX} xmlns="http://www.w3.org/2000/svg">
      <path d={FIELDPANE_MARK_PATH} fill="currentColor" />
    </svg>
  );
}
