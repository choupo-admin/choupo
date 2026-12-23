// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The layout every glass scene of the EduTools shares (C1004 S3, C1010): the
 *  scene, the colour bar of its tint, and the card, a SIBLING of the scene
 *  (beside it, or under it when the picture takes the whole column), never
 *  inside the scene's overlay; the banner over the picture says what is engine
 *  and what is drawing.
 */
import type { ReactNode } from "react";
import { Box, Paper, Text } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { rampGradient, type TintScale } from "./sceneKit.js";
import { GlassLabView } from "../../glassLab/GlassLabView.js";
import type { Kit, KitScene } from "../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../glassLab/room.js";
import type { ViewMode } from "../../glassLab/modes.js";
import type { TierName } from "../../glassLab/quality.js";
import type { GlassLabViewProps } from "../../glassLab/GlassLabView.js";
import type { NumRecord } from "../../glassLab/tween.js";

export interface SceneLayoutProps<S extends NumRecord> {
  /** prefix of the data-testid of the layout, scene, card and banner: `<id>-layout`, `-scene`, `-card`, `-banner` */
  id: string;
  build(kit: Kit): KitScene<S>;
  state: S;
  room: RoomOptions;
  camera: { position: [number, number, number]; target: [number, number, number]; fov: number; far?: number; minAspect?: number };
  light: { position: [number, number, number]; target: [number, number, number]; extent: number };
  title: string;
  rows: { label: string; value: string }[];
  hint?: string;
  /** the colour bars of the tints */
  scales?: TintScale[];
  /** the card under the scene, so that the picture takes the whole column */
  below?: boolean;
  banner: string;
  soundMap: NonNullable<GlassLabViewProps<S>["soundMap"]>;
  onPick?(id: string): void;
  /** the parts the reader operates in the scene (C1022) */
  grips?: GlassLabViewProps<S>["grips"];
  fallback: ReactNode;
  /** a flat drawing shown in place of the scene in the schematic view (default: the scene's own schematic) */
  drawing?: ReactNode;
  height?: number;
  /** width over height of the picture in a narrow column (default 4/3, never lower than 260 px); a wide apparatus asks for more */
  aspect?: number;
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

/** A colour bar with its two end values. */
function ScaleBar({ id, s }: { id: string; s: TintScale }): JSX.Element {
  return (
    <Box data-testid={`${id}-scale`} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
      <Text size="xs">{s.label}</Text>
      <Text size="xs">{s.lo}</Text>
      <Box style={{ width: 120, height: 10, borderRadius: 2, background: rampGradient() }} />
      <Text size="xs">{s.hi}</Text>
    </Box>
  );
}

export function SceneLayout<S extends NumRecord>(p: SceneLayoutProps<S>): JSX.Element {
  //  a narrow column gets a lower picture, so that the apparatus is not a strip in a tall box
  const { ref, width } = useElementSize();
  const base = p.height ?? 480;
  const height = width > 0 ? Math.min(base, p.aspect ? Math.round(width / p.aspect) : Math.max(260, Math.round(width * 0.75))) : base;
  const side = p.below ? { alignSelf: "stretch" } : { flex: `0 0 ${p.cardWidth ?? 260}px`, alignSelf: "flex-start" };
  const card = (
    <Paper p="xs" withBorder shadow="xs" style={{ ...side, maxWidth: "100%", background: "var(--mantine-color-body)" }} data-testid={`${p.id}-card`}>
      <Text size="sm" fw={600}>{p.title}</Text>
      {p.rows.map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value}</Text>)}
      {p.cardExtra}
      {p.hint && <Text size="xs" c="dimmed">{p.hint}</Text>}
    </Paper>
  );
  //  the card is a SIBLING of the scene, never inside its overlay
  return (
    <div style={{ display: "flex", flexDirection: p.below ? "column" : "row", flexWrap: p.below ? "nowrap" : "wrap", gap: p.below ? 8 : 16, alignItems: "flex-start", padding: "0 16px" }} data-testid={`${p.id}-layout`} {...p.attrs}>
      <div ref={ref} style={{ ...(p.below ? { alignSelf: "stretch" } : { flex: "1 1 520px" }), minWidth: 0 }} data-testid={`${p.id}-scene`}>
        <GlassLabView build={p.build} state={p.state} room={p.room} soundMap={p.soundMap} camera={p.camera} light={p.light}
          fallback={p.fallback} drawing={p.drawing} height={height} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime} onPick={p.onPick} grips={p.grips}
          banner={<Text size="xs" c="dimmed" data-testid={`${p.id}-banner`}>{p.banner}</Text>} />
        {p.scales?.map((s) => <ScaleBar key={s.label} id={p.id} s={s} />)}
      </div>
      {card}
    </div>
  );
}
