import { describe, expect, it } from "vitest";
import { RANGE_THUMB_PX, rangeFillCss } from "../src/range";
import { THEME_STORAGE_KEY, resolveTheme, wordmarkSrc } from "../src/theme-resolve";

describe("theme resolution", () => {
  it("uses a stored light or dark preference over the system scheme", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("falls back to prefers-color-scheme when nothing is stored", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(undefined, false)).toBe("light");
    expect(resolveTheme("sepia", true)).toBe("dark");
  });

  it("exposes a stable localStorage key and theme-specific wordmarks", () => {
    expect(THEME_STORAGE_KEY).toBe("saturnsplit-theme");
    expect(wordmarkSrc("light")).toBe("/assets/saturnsplit-wordmark.svg");
    expect(wordmarkSrc("dark")).toBe("/assets/saturnsplit-wordmark-dark.svg");
  });
});

describe("range fill alignment", () => {
  it("centers the fill on the thumb across the 0–100 range", () => {
    expect(RANGE_THUMB_PX).toBe(16);
    expect(rangeFillCss(0)).toBe("calc(8px + (100% - 16px) * 0)");
    expect(rangeFillCss(10)).toBe("calc(8px + (100% - 16px) * 0.1)");
    expect(rangeFillCss(13)).toBe("calc(8px + (100% - 16px) * 0.13)");
    expect(rangeFillCss(50)).toBe("calc(8px + (100% - 16px) * 0.5)");
    expect(rangeFillCss(65)).toBe("calc(8px + (100% - 16px) * 0.65)");
    expect(rangeFillCss(100)).toBe("calc(8px + (100% - 16px) * 1)");
  });

  it("clamps out-of-range percentages", () => {
    expect(rangeFillCss(-4)).toBe("calc(8px + (100% - 16px) * 0)");
    expect(rangeFillCss(140)).toBe("calc(8px + (100% - 16px) * 1)");
  });
});
