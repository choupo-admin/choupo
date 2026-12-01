// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// AppearanceSection (C579): the ONE home of the theme choice, a section of the
// preferences panel (UnitsMenu, sliders icon); the top bar keeps only the quick
// ThemeModeToggle.  Mode (Light / Dark / System), six palette swatches
// with names, an optional custom accent (refused, with the reason on screen,
// below 4.5:1 on the active panel) and "Restore default".  Changes apply at
// once; nothing to confirm.  State and storage: theme/themeState.ts.

import { useState, useSyncExternalStore } from "react";
import { ActionIcon, Button, ColorSwatch, Divider, Group, SegmentedControl, Stack, Text, TextInput, Tooltip } from "@mantine/core";
import { IconDeviceDesktop, IconMoon, IconSun } from "@tabler/icons-react";
import {
  PALETTES, accentRefusal, getThemeState, normaliseHex, paletteTokens, resolveMode, restoreDefaultTheme,
  setThemeState, subscribeTheme, type ThemeMode,
} from "../theme/themeState.js";
import { useStore } from "../state/store.js";
import type { ColorScheme } from "./plotting/palette.js";

const NEXT: Record<ThemeMode, ThemeMode> = { light: "dark", dark: "system", system: "light" };

/** Top-bar quick toggle: Light -> Dark -> System.  Everything else is in Appearance. */
export function ThemeModeToggle() {
  const st = useSyncExternalStore(subscribeTheme, getThemeState);
  const Icon = st.mode === "light" ? IconSun : st.mode === "dark" ? IconMoon : IconDeviceDesktop;
  const label = `Mode: ${st.mode} (click for ${NEXT[st.mode]})`;
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon variant="subtle" size="sm" color="gray" aria-label={label}
        onClick={() => setThemeState({ ...st, mode: NEXT[st.mode] })}>
        <Icon size={15} />
      </ActionIcon>
    </Tooltip>
  );
}

export function AppearanceSection() {
  const st = useSyncExternalStore(subscribeTheme, getThemeState);
  const prefs = useStore((s) => s.displayPrefs);
  const setPrefs = useStore((s) => s.setDisplayPrefs);
  const [draft, setDraft] = useState(st.accent ?? "");
  const [refusal, setRefusal] = useState<string | null>(null);
  const tryAccent = (v: string) => {
    setDraft(v);
    if (v.trim() === "") { setRefusal(null); setThemeState({ palette: st.palette, mode: st.mode }); return; }
    const r = accentRefusal(v, st.palette, st.mode);
    setRefusal(r);
    if (!r) setThemeState({ ...st, accent: normaliseHex(v)! });
  };
  const pick = (palette: typeof st.palette) => {
    const next = { ...st, palette };
    if (st.accent && accentRefusal(st.accent, palette, st.mode)) { delete next.accent; setDraft(""); setRefusal(null); }
    setThemeState(next);
  };

  return (
    <Stack gap="sm" aria-label="Appearance">
      <Divider label="Appearance" labelPosition="left" />
      <SegmentedControl
        size="xs" fullWidth value={st.mode} aria-label="Mode"
        onChange={(v) => setThemeState({ ...st, mode: v as ThemeMode })}
        data={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]}
      />
      <div>
        <Text size="xs" c="dimmed" mb={4}>Palette: {PALETTES.find((p) => p.id === st.palette)?.name}</Text>
        <Group gap={6}>
          {PALETTES.map((p) => {
            // The swatch is the palette's signature in BOTH modes: its dark background, panel and accent
            // (the light backgrounds are near-white and read as empty circles).
            const t = paletteTokens(p.id, "dark");
            const tc = paletteTokens(st.palette, resolveMode(st.mode));
            const on = st.palette === p.id;
            return (
              <Tooltip key={p.id} label={p.name} withArrow>
                <ColorSwatch
                  component="button" type="button" size={28} color={t.accent}
                  aria-label={`${p.name} palette`} title={p.name} aria-pressed={st.palette === p.id}
                  onClick={() => pick(p.id)}
                  style={{ cursor: "pointer", border: `2px solid ${on ? tc.accent : tc.border}`, outline: on ? `2px solid ${tc.accent}` : "none", outlineOffset: 2 }}
                />
              </Tooltip>
            );
          })}
        </Group>
      </div>
      <TextInput
        size="xs" label="Custom accent (optional)" placeholder="#rrggbb"
        value={draft} onChange={(e) => tryAccent(e.currentTarget.value)}
        error={refusal ?? undefined}
      />
      <Group justify="space-between" wrap="nowrap">
        <Text size="xs" c="dimmed">Stream colours</Text>
        <SegmentedControl size="xs" value={prefs.colorScheme} aria-label="Stream colours"
          data={[{ value: "default", label: "Default" }, { value: "cvd-safe", label: "Colour-vision safe" }]}
          onChange={(v) => setPrefs({ colorScheme: v as ColorScheme })} />
      </Group>
      <Button size="xs" variant="default" onClick={() => { restoreDefaultTheme(); setDraft(""); setRefusal(null); setPrefs({ colorScheme: "default" }); }}>
        Restore default
      </Button>
    </Stack>
  );
}
