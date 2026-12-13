import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";

/** Progress ring: [pct] 0..1 (values above 1 render full). */
export function Ring({
  size,
  pct,
  color,
  track = "#ffffff22",
  stroke = 18,
  children,
}: {
  size: number;
  pct: number;
  color: string;
  track?: string;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c * Math.min(Math.max(pct, 0), 1)} ${c}`}
          strokeLinecap="round"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      {children}
    </View>
  );
}
