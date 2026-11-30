// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { SEMANTIC, SEMANTIC_GLYPH, PALETTES } from "../src/theme/tokens.generated";
import { MANTINE_TUPLES, PALETTE_IDS } from "../src/theme/mantine.generated";
import { theme } from "../src/theme";

describe("theme tokens (C579)", () => {
  it("every semantic ink carries its own glyph, so no message is colour alone", () => {
    const keys = Object.keys(SEMANTIC.dark);
    expect(Object.keys(SEMANTIC.light)).toEqual(keys);
    const glyphs = keys.map((k) => (SEMANTIC_GLYPH as Record<string, string>)[k]);
    expect(glyphs.every((g) => typeof g === "string" && g.length > 0)).toBe(true);
    expect(new Set(glyphs).size).toBe(keys.length);
  });
  it("six palettes, each with ten-step Mantine tuples", () => {
    expect(PALETTE_IDS.length).toBe(6);
    expect(PALETTES.length).toBe(6);
    for (const id of PALETTE_IDS) {
      expect(MANTINE_TUPLES[id].accent).toHaveLength(10);
      expect(MANTINE_TUPLES[id].dark).toHaveLength(10);
    }
  });
  it("the default theme still carries today's accent and graphite tuples", () => {
    expect(theme.colors?.accent?.[6]).toBe("#00acc1");
    expect(theme.colors?.dark?.[8]).toBe("#121A1C");
  });
});
