// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The layout every glass scene of the EduTools shares (C1004 S3, C1010): the
 *  scene on the left, its card a SIBLING beside it (below it on a phone), never
 *  inside the scene's overlay; the banner under the picture says what is engine
 *  and what is drawing.
 */
import type { ReactNode } from "react";
import { Paper, Text } from "@mantine/core";
import { GlassLabView } from "../../glassLab/GlassLabView.js";
import type { Kit, KitScene } from "../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../glassLab/room.js";
import type { ViewMode } from "../../glassLab/modes.js";
import type { TierName } from "../../glassLab/quality.js";
import type { NumRecord } from "../../glassLab/tween.js";

export interface SceneLayoutProps<S extends NumRecord> {
  /** prefix of the data-testid of the layout, scene, card and banner: `<id>-layout`, `-scene`, `-card`, `-banner` */
  id: string;
  build(kit: Kit): KitScene<S>;
  state: S;
  room: RoomOptions;
  camera: { position: [number, number, number]; target: [number, number, number]; fov: number; far?: number };
  light: { position: [number, number, number]; target: [number, number, number]; extent: number };
  title: string;
  rows: { label: string; value: string }[];
  hint: string;
  banner: string;
  soundMap(s: S): Record<string, never>;
  onPick?(id: string): void;
  fallback: ReactNode;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
  /** more content in the card (a badge, a table) */
  cardExtra?: ReactNode;
  /** extra attributes on the layout element (a `data-kind` the tests read) */
  attrs?: Record<string, string>;
  /** card width in px (default 260) */
  cardWidth?: number;
}

export function SceneLayout<S extends NumRecord>(p: SceneLayoutProps<S>): JSX.Element {
  const card = (
    <Paper p="xs" withBorder shadow="xs" style={{ flex: `0 0 ${p.cardWidth ?? 260}px`, maxWidth: "100%", alignSelf: "flex-start", background: "var(--mantine-color-body)" }} data-testid={`${p.id}-card`}>
      <Text size="sm" fw={600}>{p.title}</Text>
      {p.rows.map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value}</Text>)}
      {p.cardExtra}
      <Text size="xs" c="dimmed">{p.hint}</Text>
    </Paper>
  );
  //  the card is a SIBLING of the scene, never inside its overlay: beside it on a wide screen, below it on a phone
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start", padding: "0 16px" }} data-testid={`${p.id}-layout`} {...p.attrs}>
      <div style={{ flex: "1 1 520px", minWidth: 0 }} data-testid={`${p.id}-scene`}>
        <GlassLabView build={p.build} state={p.state} room={p.room} soundMap={p.soundMap} camera={p.camera} light={p.light}
          fallback={p.fallback} height={p.height ?? 480} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime} onPick={p.onPick}
          banner={<Text size="xs" c="dimmed" data-testid={`${p.id}-banner`}>{p.banner}</Text>} />
      </div>
      {card}
    </div>
  );
}
