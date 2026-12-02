// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// ThemeModeToggle (C579, reverted 12-01): the top-bar quick toggle
// Light -> Dark -> System.  The palette is fixed (original-choupo); there is
// no palette choice.  State and storage: theme/themeState.ts.

import { useSyncExternalStore } from "react";
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconDeviceDesktop, IconMoon, IconSun } from "@tabler/icons-react";
import { getThemeState, setThemeState, subscribeTheme, type ThemeMode } from "../theme/themeState.js";

const NEXT: Record<ThemeMode, ThemeMode> = { light: "dark", dark: "system", system: "light" };

/** Top-bar quick toggle: Light -> Dark -> System.   */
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
