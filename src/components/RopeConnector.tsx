export type ConnectorTone =
  | "default"
  | "active"
  | "success"
  | "accent"
  | "danger";

interface RopeConnectorProps {
  orientation?: "vertical" | "horizontal";
  dashed?: boolean;
  tone?: ConnectorTone;
  animateDraw?: boolean;
  glow?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<ConnectorTone, string> = {
  default: "text-[var(--muted)]",
  active: "text-[var(--accent)]",
  success: "text-[var(--reel)]",
  accent: "text-[var(--accent)]",
  danger: "text-[var(--lobby)]",
};

export function RopeConnector({
  orientation = "vertical",
  dashed = false,
  tone = "default",
  animateDraw = false,
  glow = false,
  className = "",
}: RopeConnectorProps) {
  const toneClass = TONE_CLASSES[tone];
  const glowStyle = glow
    ? { filter: "drop-shadow(0 0 6px currentColor)" }
    : undefined;

  if (orientation === "horizontal") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 48 16"
        style={glowStyle}
        className={`h-4 w-10 shrink-0 transition-colors duration-300 ${toneClass} ${className}`}
        fill="none"
      >
        <line
          x1="2"
          y1="8"
          x2="40"
          y2="8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={dashed ? "4 4" : undefined}
          pathLength={100}
          className={!dashed && animateDraw ? "animate-hc-line-draw" : ""}
        />
        <path
          d="M37 3.5 L43.5 8 L37 12.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 32"
      style={glowStyle}
      className={`h-7 w-4 shrink-0 transition-colors duration-300 ${toneClass} ${className}`}
      fill="none"
    >
      <line
        x1="9"
        y1="2"
        x2="9"
        y2="25"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={dashed ? "3 3" : undefined}
        pathLength={100}
        className={!dashed && animateDraw ? "animate-hc-line-draw" : ""}
      />
      <path
        d="M5 22 L9 27.5 L13 22"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
