export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "saturnsplit-theme";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

export function resolveTheme(stored: string | null | undefined, prefersDark: boolean): Theme {
  if (isTheme(stored)) return stored;
  return prefersDark ? "dark" : "light";
}

export function wordmarkSrc(theme: Theme): string {
  return theme === "dark" ? "/assets/saturnsplit-wordmark-dark.svg" : "/assets/saturnsplit-wordmark.svg";
}
