// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// THEME STATE (C579 S2): palette (six ids), mode (light / dark / system) and an
// optional custom accent, kept in ONE localStorage key `choupo-theme`
// (JSON {v:1, palette, mode, accent?}) and applied as data attributes on <html>
// (`data-palette`, `data-mode`) that tokens.generated.css keys on.  The legacy
// `choupo-color-scheme` key is read once for the mode.  The pre-paint twin of
// this file is the inline script in gui/index.html (it must agree on the key
// and the attribute names).  Colour values are NEVER written here: they come
// from tokens.generated.ts / mantine.generated.ts (gen_theme.py).

import { createTheme, type MantineColorScheme, type MantineColorSchemeManager, type MantineColorsTuple } from "@mantine/core";
import { theme as baseTheme } from "../theme.js";
import { DEFAULT_PALETTE, MANTINE_TUPLES, PALETTE_IDS, type PaletteId } from "./mantine.generated";
import { PALETTES } from "./tokens.generated";

export const THEME_KEY = "choupo-theme";
export const LEGACY_KEY = "choupo-color-scheme";
export type ThemeMode = "light" | "dark" | "system";
export interface ThemeState { palette: PaletteId; mode: ThemeMode; accent?: string }
export const DEFAULT_STATE: ThemeState = { palette: DEFAULT_PALETTE, mode: "light" };
export { PALETTE_IDS, PALETTES };
export type { PaletteId };

// ---- WCAG contrast: the same formula as bin/curate/gen_theme.py (lum/contrast) ----
function lum(h: string): number {
  const f = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const n = parseInt(h.slice(1), 16);
  return 0.2126 * f(((n >> 16) & 255) / 255) + 0.7152 * f(((n >> 8) & 255) / 255) + 0.0722 * f((n & 255) / 255);
}
export function contrast(a: string, b: string): number {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const MIN_ACCENT_CONTRAST = 4.5;
export function normaliseHex(s: string): string | null {
  const t = s.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(t)) return "#" + t.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/.test(t) ? "#" + t : null;
}

export function systemIsDark(): boolean {
  try { return !!window.matchMedia?.("(prefers-color-scheme: dark)").matches; } catch { return false; }
}
export function resolveMode(m: ThemeMode): "light" | "dark" {
  return m === "system" ? (systemIsDark() ? "dark" : "light") : m;
}
export function paletteTokens(id: PaletteId, mode: "light" | "dark") {
  const p = PALETTES.find((x) => x.id === id) ?? PALETTES[0];
  return p[mode];
}

/** null when the accent is acceptable on the active panel, else the visible reason. */
export function accentRefusal(hex: string, palette: PaletteId, mode: ThemeMode): string | null {
  const c = normaliseHex(hex);
  if (!c) return "Not a colour: write it as #rrggbb.";
  const panel = paletteTokens(palette, resolveMode(mode)).panel;
  const r = contrast(c, panel);
  return r >= MIN_ACCENT_CONTRAST
    ? null
    : `Refused: ${c} has contrast ${r.toFixed(2)}:1 on this panel (${panel}); at least ${MIN_ACCENT_CONTRAST}:1 is needed to stay readable.`;
}

// ---- storage ----
function parse(raw: string | null): ThemeState | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    if (!o || o.v !== 1) return null;
    const palette: PaletteId = (PALETTE_IDS as readonly string[]).includes(o.palette) ? o.palette : DEFAULT_STATE.palette;
    const mode: ThemeMode = o.mode === "dark" || o.mode === "system" || o.mode === "light" ? o.mode : DEFAULT_STATE.mode;
    const accent = typeof o.accent === "string" ? normaliseHex(o.accent) ?? undefined : undefined;
    return accent ? { palette, mode, accent } : { palette, mode };
  } catch { return null; }
}
export function loadThemeState(): ThemeState {
  try {
    const s = parse(localStorage.getItem(THEME_KEY));
    if (s) return s;
    const legacy = localStorage.getItem(LEGACY_KEY);       // migration: the mode only
    if (legacy === "dark" || legacy === "light") return { ...DEFAULT_STATE, mode: legacy };
    if (legacy === "auto") return { ...DEFAULT_STATE, mode: "system" };
  } catch { /* storage blocked: defaults */ }
  return { ...DEFAULT_STATE };
}
function persist(s: ThemeState): void {
  try { localStorage.setItem(THEME_KEY, JSON.stringify({ v: 1, ...s })); } catch { /* ignore */ }
}

// ---- store ----
let state: ThemeState = loadThemeState();
const listeners = new Set<() => void>();
export const getThemeState = () => state;
export function subscribeTheme(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function setThemeState(next: ThemeState, doc: Document = document): void {
  state = next;
  persist(next);
  applyThemeToDocument(next, doc);
  listeners.forEach((f) => f());
}
export function restoreDefaultTheme(): void { setThemeState({ ...DEFAULT_STATE }); }
/** Test hook: re-read storage. */
export function reloadThemeState(): ThemeState { state = loadThemeState(); return state; }

/** Attributes + theme-color + the custom-accent vars on <html> (also the pop-out's document). */
export function applyThemeToDocument(s: ThemeState, doc: Document = document): void {
  const mode = resolveMode(s.mode);
  const el = doc.documentElement;
  el.setAttribute("data-palette", s.palette);
  el.setAttribute("data-mode", mode);
  const t = paletteTokens(s.palette, mode);
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.bg);
  if (s.accent && !accentRefusal(s.accent, s.palette, s.mode)) {
    el.style.setProperty("--choupo-accent", s.accent);
    el.style.setProperty("--choupo-accent-ink", contrast("#ffffff", s.accent) >= contrast("#0b0f0e", s.accent) ? "#ffffff" : "#0b0f0e");
  } else {
    el.style.removeProperty("--choupo-accent");
    el.style.removeProperty("--choupo-accent-ink");
  }
}

// ---- Mantine ----
const mix = (a: string, b: string, t: number): string => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return "#" + [16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, "0")).join("");
};
function customTuple(accent: string): MantineColorsTuple {
  const tints = [0.88, 0.7, 0.48, 0.24].map((x) => mix(accent, "#ffffff", x));
  const shades = [0.12, 0.24, 0.36].map((x) => mix(accent, "#000000", x));
  return [...tints, accent, accent, accent, ...shades] as unknown as MantineColorsTuple;
}
/** The Mantine theme for a state: the base theme (theme.ts) with the palette's tuples. */
export function buildAppTheme(s: ThemeState = state) {
  const tup = MANTINE_TUPLES[s.palette] ?? MANTINE_TUPLES[DEFAULT_PALETTE];
  const accent = s.accent && !accentRefusal(s.accent, s.palette, s.mode)
    ? customTuple(normaliseHex(s.accent)!)
    : (tup.accent as unknown as MantineColorsTuple);
  return createTheme({ ...baseTheme, colors: { ...baseTheme.colors, accent, dark: tup.dark as unknown as MantineColorsTuple } });
}

/** Mantine colour-scheme manager reading/writing the `mode` of `choupo-theme`.  Never forceColorScheme. */
export function themeColorSchemeManager(): MantineColorSchemeManager {
  let unsub: (() => void) | null = null;
  const toScheme = (m: ThemeMode): MantineColorScheme => (m === "system" ? "auto" : m);
  return {
    get: () => toScheme(getThemeState().mode),
    set: (v) => {
      const mode: ThemeMode = v === "auto" ? "system" : v;
      if (mode !== getThemeState().mode) setThemeState({ ...getThemeState(), mode });
    },
    subscribe: (onUpdate) => {
      unsub?.();
      unsub = subscribeTheme(() => onUpdate(toScheme(getThemeState().mode)));
    },
    unsubscribe: () => { unsub?.(); unsub = null; },
    clear: () => { restoreDefaultTheme(); },
  };
}
