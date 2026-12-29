export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 48,
} as const;
export const layout = {
  desktopBreakpoint: 1024,
  contentMaxWidth: 1100,
  formMaxWidth: 640,
  sidebarWidth: 232,
} as const;
/** Nothing in the app is smaller than caption. */
export const typography = {
  caption: 13,
  label: 14,
  body: 16,
  bodyStrong: 16,
  title: 20,
  headline: 24,
  display: 34,
} as const;
export const touch = { min: 48, chip: 44 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;

/** Balance cards: the account's own color, darkened so white text is readable. */
export const balanceCard = {
  shade: "rgba(0,0,0,0.3)",
  text: "#FFFFFF",
  textMuted: "rgba(255,255,255,0.82)",
  negative: "#FFC4C6",
  height: 172,
  /** On wide screens the card stops growing here. */
  maxWidth: 380,
  /** How much of each following card shows on the right. */
  peek: 20,
} as const;

export const lightColors = {
  primary: "#5B5CE2",
  onPrimary: "#FFFFFF",
  primarySoft: "#EEEEFF",
  success: "#16A36A",
  successSoft: "#E7F7F0",
  danger: "#E5484D",
  dangerSoft: "#FDEBEC",
  warning: "#F5A524",
  background: "#F7F8FA",
  surface: "#FFFFFF",
  text: "#111318",
  textMuted: "#71717A",
  border: "#E8E8ED",
  shadow: "#13131A",
  overlay: "rgba(0,0,0,0.45)",
  warningSoft: "#FEF3DC",
} as const;

export const darkColors = {
  primary: "#8B8CF6",
  onPrimary: "#FFFFFF",
  primarySoft: "#29294A",
  success: "#43C992",
  successSoft: "#173A2C",
  danger: "#FF6B70",
  dangerSoft: "#431F23",
  warning: "#F8BE5C",
  background: "#0B0C10",
  surface: "#17181E",
  text: "#F7F7FA",
  textMuted: "#A6A7B0",
  border: "#292B34",
  shadow: "#000000",
  overlay: "rgba(0,0,0,0.6)",
  warningSoft: "#3F3115",
} as const;

export type AppColors = typeof lightColors | typeof darkColors;
