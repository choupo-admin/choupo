// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// ThemeMenu (C579 S2): ONE discreet popover in the top bar replacing the old
// colour-scheme toggle.  Mode (Light / Dark / System), six palette swatches
// with names, an optional custom accent (refused, with the reason on screen,
// below 4.5:1 on the active panel) and "Restore default".  Changes apply at
// once; nothing to confirm.  State and storage: theme/themeState.ts.

import { useState, useSyncExternalStore } from "react";
import { ActionIcon, Button, ColorSwatch, Group, Popover, SegmentedControl, Stack, Text, TextInput, Tooltip } from "@mantine/core";
import { IconPalette } from "@tabler/icons-react";
import {
  PALETTES, accentRefusal, getThemeState, normaliseHex, paletteTokens, restoreDefaultTheme,
  setThemeState, subscribeTheme, type ThemeMode,
} from "../theme/themeState.js";

export function ThemeMenu() {
  const st = useSyncExternalStore(subscribeTheme, getThemeState);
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
    <Popover position="bottom-end" withArrow shadow="md" width={260} withinPortal>
      <Popover.Target>
        <Tooltip label="Appearance: mode, palette, accent" withArrow>
          <ActionIcon variant="subtle" size="sm" color="gray" aria-label="Appearance">
            <IconPalette size={15} />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="sm">
          <SegmentedControl
            size="xs" fullWidth value={st.mode} aria-label="Mode"
            onChange={(v) => setThemeState({ ...st, mode: v as ThemeMode })}
            data={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]}
          />
          <div>
            <Text size="xs" c="dimmed" mb={4}>Palette: {PALETTES.find((p) => p.id === st.palette)?.name}</Text>
            <Group gap={6}>
              {PALETTES.map((p) => {
                const t = paletteTokens(p.id, "dark");
                return (
                  <Tooltip key={p.id} label={p.name} withArrow>
                    <ColorSwatch
                      component="button" type="button" size={26} color={t.bg}
                      aria-label={p.name} aria-pressed={st.palette === p.id}
                      onClick={() => pick(p.id)}
                      style={{ cursor: "pointer", border: `2px solid ${st.palette === p.id ? t.accent : "transparent"}`, boxShadow: `inset -9px 0 0 ${t.accent}` }}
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
          <Button size="xs" variant="default" onClick={() => { restoreDefaultTheme(); setDraft(""); setRefusal(null); }}>
            Restore default
          </Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
