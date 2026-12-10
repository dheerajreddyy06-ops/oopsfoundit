/**
 * Theme preference helpers shared by ThemeProvider and unit tests.
 * Supports persisted user override and system prefers-color-scheme fallback.
 */

export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "ofi_theme_mode_v1";

export function parseStoredTheme(raw: string | null | undefined): ThemeMode | null {
  if (raw === "light" || raw === "dark") {
    return raw;
  }
  return null;
}

export function resolveInitialTheme(
  stored: string | null | undefined,
  prefersDark: boolean
): ThemeMode {
  const parsed = parseStoredTheme(stored);
  if (parsed) return parsed;
  return prefersDark ? "dark" : "light";
}

export function resolveNextTheme(current: ThemeMode): ThemeMode {
  return current === "dark" ? "light" : "dark";
}
