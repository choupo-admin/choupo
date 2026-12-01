// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_STATE, LEGACY_KEY, THEME_KEY, applyThemeToDocument, buildAppTheme,
  contrast, loadThemeState, reloadThemeState, restoreDefaultTheme, setThemeState, themeColorSchemeManager,
} from "../src/theme/themeState";

// Node environment (no jsdom in this repo): a minimal storage and <html> stand-in.
const store = new Map<string, string>();
const attrs = new Map<string, string>();
const styleProps = new Map<string, string>();
const fakeDoc = {
  documentElement: {
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    getAttribute: (k: string) => attrs.get(k) ?? null,
    style: { setProperty: (k: string, v: string) => styleProps.set(k, v), removeProperty: (k: string) => styleProps.delete(k) },
  },
  querySelector: () => null,
} as unknown as Document;
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
});
vi.stubGlobal("document", fakeDoc);
vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });

beforeEach(() => { store.clear(); attrs.clear(); styleProps.clear(); reloadThemeState(); });

describe("theme state", () => {
  it("defaults to Original Choupo, system", () => {
    expect(loadThemeState()).toEqual(DEFAULT_STATE);
    expect(DEFAULT_STATE).toEqual({ palette: "original-choupo", mode: "system" });
  });
  it("migrates the legacy colour-scheme key for the mode", () => {
    localStorage.setItem(LEGACY_KEY, "dark");
    expect(loadThemeState().mode).toBe("dark");
    localStorage.setItem(LEGACY_KEY, "auto");
    expect(loadThemeState().mode).toBe("system");
  });
  it("persists only the mode to choupo-theme", () => {
    setThemeState({ palette: "original-choupo", mode: "dark" });
    expect(JSON.parse(localStorage.getItem(THEME_KEY)!)).toEqual({ v: 1, mode: "dark" });
  });
  it("ignores a stored non-original palette and accent (no error), keeps the mode", () => {
    localStorage.setItem(THEME_KEY, JSON.stringify({ v: 1, palette: "burgundy", mode: "light", accent: "#cf9b9e" }));
    expect(loadThemeState()).toEqual({ palette: "original-choupo", mode: "light" });
  });
  it("the new key wins over the legacy one", () => {
    localStorage.setItem(LEGACY_KEY, "dark");
    setThemeState({ palette: "original-choupo", mode: "light" });
    expect(loadThemeState()).toEqual({ palette: "original-choupo", mode: "light" });
  });
  it("sets data attributes on <html>, always the original palette", () => {
    applyThemeToDocument({ palette: "original-choupo", mode: "dark" });
    expect(fakeDoc.documentElement.getAttribute("data-palette")).toBe("original-choupo");
    expect(fakeDoc.documentElement.getAttribute("data-mode")).toBe("dark");
  });
  it("contrast matches the generator's WCAG formula", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });
  it("restore default clears everything; Mantine manager maps system to auto", () => {
    setThemeState({ palette: "original-choupo", mode: "system" });
    const m = themeColorSchemeManager();
    expect(m.get("light")).toBe("auto");
    m.set("dark");
    expect(loadThemeState().mode).toBe("dark");
    restoreDefaultTheme();
    expect(loadThemeState()).toEqual(DEFAULT_STATE);
  });
  it("buildAppTheme gives Original Choupo the tuples theme.ts always had", () => {
    expect(buildAppTheme(DEFAULT_STATE).colors!.accent![4]).toBe("#26c6da");
  });
});
