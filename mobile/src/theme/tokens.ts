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
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;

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
} as const;

export type AppColors = typeof lightColors | typeof darkColors;
