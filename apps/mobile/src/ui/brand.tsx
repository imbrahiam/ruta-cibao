import { BRAND_COLORS, MARK } from "@ruta/shared/brand";
import Svg, { G, Path, Rect } from "react-native-svg";

/** Vínculo on the same flat pine tile the launcher icon uses. */
export function BrandMark({ size = 48 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${MARK.viewBox} ${MARK.viewBox}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Rect
        width={MARK.viewBox}
        height={MARK.viewBox}
        rx={MARK.viewBox * 0.225}
        fill={BRAND_COLORS.pine}
      />
      <G
        transform={MARK.transform}
        stroke={BRAND_COLORS.white}
        strokeWidth={MARK.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {MARK.links.map((link) => (
          <Path key={link} d={link} />
        ))}
      </G>
    </Svg>
  );
}
