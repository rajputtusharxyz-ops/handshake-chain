export interface DayAccent {
  bg: string;
  fg: string;
  ring: string;
  soft: string;
  label: string;
}

const WEEKDAY_ACCENTS: DayAccent[] = [
  {
    label: "Monday",
    bg: "#EAB308",
    fg: "#181410",
    ring: "#CA8A04",
    soft: "rgba(234, 179, 8, 0.14)",
  },
  {
    label: "Tuesday",
    bg: "#F97316",
    fg: "#FFFFFF",
    ring: "#EA580C",
    soft: "rgba(249, 115, 22, 0.14)",
  },
  {
    label: "Wednesday",
    bg: "#0D9488",
    fg: "#FFFFFF",
    ring: "#0F766E",
    soft: "rgba(13, 148, 136, 0.14)",
  },
  {
    label: "Thursday",
    bg: "#2563EB",
    fg: "#FFFFFF",
    ring: "#1D4ED8",
    soft: "rgba(37, 99, 235, 0.14)",
  },
  {
    label: "Friday",
    bg: "#7C3AED",
    fg: "#FFFFFF",
    ring: "#6D28D9",
    soft: "rgba(124, 58, 237, 0.14)",
  },
  {
    label: "Saturday",
    bg: "#E11D48",
    fg: "#FFFFFF",
    ring: "#BE123C",
    soft: "rgba(225, 29, 72, 0.14)",
  },
  {
    label: "Sunday",
    bg: "#059669",
    fg: "#FFFFFF",
    ring: "#047857",
    soft: "rgba(5, 150, 105, 0.14)",
  },
];

/**
 * Returns 0 for Monday .. 6 for Sunday for a YYYY-MM-DD date string.
 */
export function getWeekdayIndexMondayFirst(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  return (utcDay + 6) % 7;
}

export function getDayAccent(dateStr: string): DayAccent {
  return WEEKDAY_ACCENTS[getWeekdayIndexMondayFirst(dateStr)];
}
