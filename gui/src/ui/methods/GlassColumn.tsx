/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  GlassColumn -- the figure of C672: a distillation column drawn as a glass
  cut-away (2.5D SVG), from the model object of case/glassColumn.ts.

  WHAT IS THE ENGINE'S.  The colour of each tray's liquid (and of the vapour
  space above it) is the stage's x or y of the light key, or its T; the arrows
  of the reflux, boil-up, feed and products are the engine's flows, their width
  proportional to them with a scale bar; the exchangers carry the engine's
  duties; the gauge at the rim of a tray is the engine's flood approach; the
  downcomer level is the engine's backup against a case-declared spacing; drops
  under a tray appear ONLY where the engine's weep check flags it.

  WHAT IS DECORATION (said in the caption, in grey, never carrying a number).
  The glass highlight, the elliptical perspective, the bubbles, the froth
  texture, the shape of the exchangers, the pipe runs.  Without the engine's
  weir crest the liquid layer is a drawn layer of constant depth, not the
  clear-liquid head.  The full MESH does not publish the stage traffic L_j,
  V_j yet (C672 S1): nothing is drawn as if it were.

  PICK.  A click, or Enter / Space on a focused tray, opens a card of the
  engine's numbers for that stage; the arrow keys move the pick along the
  column.  The condenser and the reboiler are pickable the same way.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Group, SegmentedControl, Table, Text } from "@mantine/core";

import {
  componentBalance, feedFlow, flowText, glassGeometry, kValue, stageBalance,
  type ColourMode, type GlassColumn as GlassModel, type GlassTray,
} from "../../case/glassColumn.js";
import { gradientColor, gradientCss } from "../plotting/palette.js";
import { OriginMark } from "./origin.js";

const RAMP = "viridis" as const;
const num = (v: number, d = 3): string => (Number.isFinite(v) ? v.toFixed(d) : "-");
export { flowText };

export type Pick = { kind: "stage"; stage: number } | { kind: "condenser" };

export interface GlassColumnProps {
  model: GlassModel;
  /** Initial colour encoding (default composition). */
  mode?: ColourMode;
  /** Initial pick, if any. */
  pick?: Pick | null;
  /** Case-declared tray spacing [mm]: with it the downcomer backup is drawn as a level. */
  traySpacing_mm?: number;
  /** Case-declared weir height [mm]: with the engine's weir crest, the clear-liquid height is drawn. */
  weirHeight_mm?: number;
}

function Arrow({ a }: { a: { kind: string; widthPx: number; flow_kmolh: number; x1: number; y1: number; x2: number; y2: number } }): JSX.Element {
  const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1);
  const hs = 5 + a.widthPx;
  const hx = a.x2, hy = a.y2;
  const p1 = [hx - hs * Math.cos(ang - 0.5), hy - hs * Math.sin(ang - 0.5)];
  const p2 = [hx - hs * Math.cos(ang + 0.5), hy - hs * Math.sin(ang + 0.5)];
  const horizontal = Math.abs(a.y2 - a.y1) < 1;
  const lx = horizontal ? (a.x1 + a.x2) / 2 : a.x1 + 14;
  const ly = horizontal ? a.y1 - a.widthPx / 2 - 5 : (a.y1 + a.y2) / 2 + 4;
  return (
    <g data-arrow={a.kind}>
      <line x1={a.x1} y1={a.y1} x2={a.x2 - 0.6 * hs * Math.cos(ang)} y2={a.y2 - 0.6 * hs * Math.sin(ang)}
        stroke="currentColor" strokeOpacity={0.75} strokeWidth={a.widthPx} />
      <polygon points={`${hx},${hy} ${p1.join(",")} ${p2.join(",")}`} fill="currentColor" fillOpacity={0.75} />
      <text x={lx} y={ly} fontSize={13} fill="currentColor" textAnchor={horizontal ? "middle" : "start"}>
        {a.kind} {flowText(a.flow_kmolh)} kmol/h
      </text>
    </g>
  );
}

function TrayShape({ t, picked, onPick, onKey, showRating, label }: {
  t: GlassTray; picked: boolean; onPick: () => void; onKey: (e: React.KeyboardEvent) => void;
  showRating: boolean; label: string;
}): JSX.Element {
  const liquid = gradientColor(t.liquidT, RAMP), vapour = gradientColor(t.vapourT, RAMP);
  const left = t.cx - t.rx, right = t.cx + t.rx;
  const gaugeX = right + 10, gaugeH = 24;
  return (
    <g data-tray={t.stage} data-picked={picked ? "yes" : "no"} data-feed={t.isFeed ? "yes" : "no"}
      data-reboiler={t.isReboiler ? "yes" : "no"}
      tabIndex={0} role="button" aria-pressed={picked} aria-label={label}
      onClick={onPick} onKeyDown={onKey} style={{ cursor: "pointer", outline: "none" }}>
      {/* vapour space above the tray: coloured by y (or T) */}
      <rect x={left} y={t.cy - 24} width={2 * t.rx} height={24 - t.ry} fill={vapour} fillOpacity={0.28} data-part="vapour" />
      {/* liquid layer on the tray */}
      <rect x={left} y={t.cy - t.liquidPx} width={2 * t.rx} height={t.liquidPx} fill={liquid} fillOpacity={0.85}
        data-part="liquid" data-liquid-engine={t.liquidIsEngine ? "yes" : "no"} />
      <ellipse cx={t.cx} cy={t.cy} rx={t.rx} ry={t.ry} fill={liquid} fillOpacity={0.9}
        stroke="currentColor" strokeOpacity={picked ? 1 : 0.55} strokeWidth={picked ? 2.5 : 1.2} data-part="rim" />
      {t.weeps && [0.25, 0.5, 0.75].map((f) => (
        <circle key={f} cx={left + 2 * t.rx * f} cy={t.cy + t.ry + 6} r={2} fill={liquid} data-part="weep" />
      ))}
      {showRating && t.flood && (
        <g data-part="flood-gauge">
          <rect x={gaugeX} y={t.cy - gaugeH + 6} width={5} height={gaugeH} fill="none" stroke="currentColor" strokeOpacity={0.5} />
          <rect x={gaugeX} y={t.cy + 6 - gaugeH * t.flood.fill} width={5} height={gaugeH * t.flood.fill}
            fill={t.flood.over ? "var(--mantine-color-red-8)" : "currentColor"} fillOpacity={t.flood.over ? 0.9 : 0.55} />
        </g>
      )}
      {t.backupFraction !== undefined && (
        <rect x={right - 14} y={t.cy - 8 - 20 * t.backupFraction} width={9} height={20 * t.backupFraction}
          fill="currentColor" fillOpacity={0.35} data-part="downcomer" />
      )}
      {t.isFeed && (
        <text x={right + 24} y={t.cy + 4} fontSize={13} fill="currentColor" data-part="feed-label">feed tray {t.stage}</text>
      )}
      {/* the reboiler is stage N but not a tray: its number is drawn on the reboiler, so the numbered trays can be counted */}
      {!t.isReboiler && (
        <text x={left + 6} y={t.cy + 3.5} fontSize={10} fill="var(--mantine-color-white)" stroke="var(--mantine-color-black)" strokeWidth={0.4} paintOrder="stroke" data-part="stage-number">
          {t.stage}
        </text>
      )}
    </g>
  );
}

export default function GlassColumn({ model, mode: mode0 = "composition", pick: pick0 = null,
  traySpacing_mm, weirHeight_mm }: GlassColumnProps): JSX.Element {
  const [mode, setMode] = useState<ColourMode>(mode0);
  const [pick, setPick] = useState<Pick | null>(pick0);
  const geo = useMemo(() => glassGeometry(model, {
    mode, ...(traySpacing_mm !== undefined ? { traySpacing_mm } : {}),
    ...(weirHeight_mm !== undefined ? { weirHeight_mm } : {}),
  }), [model, mode, traySpacing_mm, weirHeight_mm]);
  const showRating = !!model.rating;
  const picked = pick?.kind === "stage" ? pick.stage : null;

  const move = (stage: number, d: number): void => {
    const n = Math.min(model.N, Math.max(1, stage + d));
    setPick({ kind: "stage", stage: n });
    const el = document.querySelector<SVGGElement>(`[data-glass-column="${model.unit}"] [data-tray="${n}"]`);
    el?.focus();
  };
  const trayKey = (stage: number) => (e: React.KeyboardEvent): void => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPick({ kind: "stage", stage }); }
    else if (e.key === "ArrowDown") { e.preventDefault(); move(stage, 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(stage, -1); }
  };

  const { viewBox: vb, shell, legend } = geo;
  const sh = shell;

  return (
    <Box data-glass-column={model.unit} data-mode={mode}>
      <Group justify="space-between" mb="xs" wrap="wrap">
        <SegmentedControl size="xs" value={mode} onChange={(v) => setMode(v as ColourMode)}
          data={[{ value: "composition", label: "composition" }, { value: "temperature", label: "temperature" }]}
          aria-label="colour the column by" />
      </Group>
      <svg viewBox={`0 0 ${vb.w} ${vb.h}`} width="100%" role="img"
        aria-label={`Glass cut-away of the ${model.N}-stage column ${model.unit}, coloured by ${mode}`}
        style={{ maxWidth: 680, display: "block", color: "var(--mantine-color-text)" }}>
        <defs>
          <linearGradient id="glassWall" x1="0" x2="1">
            <stop offset="0" stopColor="var(--mantine-color-white)" stopOpacity={0.22} />
            <stop offset="0.12" stopColor="var(--mantine-color-white)" stopOpacity={0.05} />
            <stop offset="1" stopColor="var(--mantine-color-white)" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        {/* shell: two walls, a top rim, a glass highlight (decoration) */}
        <g data-part="shell">
          <rect x={sh.x} y={sh.y} width={sh.w} height={sh.h} fill="url(#glassWall)" stroke="currentColor" strokeOpacity={0.5} strokeWidth={1.5} rx={4} />
          <ellipse cx={sh.x + sh.w / 2} cy={sh.y} rx={sh.w / 2} ry={9} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={1.5} />
          <rect x={sh.x + 7} y={sh.y + 6} width={5} height={sh.h - 16} fill="var(--mantine-color-white)" fillOpacity={0.14} rx={2.5} data-decoration="highlight" />
        </g>
        {geo.trays.map((t) => (
          <TrayShape key={t.stage} t={t} picked={picked === t.stage} showRating={showRating}
            onPick={() => setPick({ kind: "stage", stage: t.stage })} onKey={trayKey(t.stage)}
            label={`${t.isReboiler ? "reboiler, stage" : "tray"} ${t.stage}`} />
        ))}
        {!geo.compressed && geo.trays.filter((t) => !t.isReboiler).slice(0, 12).map((t) => (
          <g key={`b${t.stage}`} data-decoration="bubbles" aria-hidden="true">
            {[0.3, 0.55, 0.75].map((f, i) => (
              <circle key={i} cx={t.cx - t.rx + 2 * t.rx * f} cy={t.cy - 3 - i * 2} r={1.6} fill="none" stroke="var(--mantine-color-white)" strokeOpacity={0.55} />
            ))}
          </g>
        ))}
        {/* condenser: the exchanger's shape is decoration, its duty and temperature the engine's */}
        <g data-part="condenser" tabIndex={0} role="button" aria-label="condenser" style={{ cursor: "pointer", outline: "none" }}
          aria-pressed={pick?.kind === "condenser"} onClick={() => setPick({ kind: "condenser" })}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPick({ kind: "condenser" }); } }}>
          <polyline points={`${sh.x + sh.w / 2},${sh.y - 9} ${sh.x + sh.w / 2},46 ${geo.condenser.x},46`} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={3} />
          <polyline points={`${geo.condenser.x + geo.condenser.w / 2},${geo.condenser.y + geo.condenser.h} ${geo.condenser.x + geo.condenser.w / 2},104 ${sh.x + sh.w / 2 + 30},104`} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
          <rect x={geo.condenser.x} y={geo.condenser.y} width={geo.condenser.w} height={geo.condenser.h} rx={6}
            fill={gradientColor(geo.condenser.t, RAMP)} fillOpacity={0.6} stroke="currentColor"
            strokeWidth={pick?.kind === "condenser" ? 2.5 : 1.2} />
          <text x={geo.condenser.x + geo.condenser.w + 8} y={geo.condenser.y + 34} fontSize={13} fill="currentColor">condenser</text>
          <text x={geo.condenser.x + geo.condenser.w + 8} y={geo.condenser.y + 48} fontSize={13} fill="currentColor">{num(geo.condenser.duty_kW, 0)} kW</text>
        </g>
        {/* reboiler: the exchanger's shape is decoration, its duty the engine's */}
        <g data-part="reboiler">
          <polyline points={`${sh.x + sh.w},${geo.reboiler.y + geo.reboiler.h - 8} ${geo.reboiler.x},${geo.reboiler.y + geo.reboiler.h - 8}`} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
          <rect x={geo.reboiler.x} y={geo.reboiler.y} width={geo.reboiler.w} height={geo.reboiler.h} rx={6}
            fill="none" stroke="currentColor" strokeOpacity={0.7} strokeWidth={1.2} />
          <text x={geo.reboiler.x + geo.reboiler.w / 2} y={geo.reboiler.y + geo.reboiler.h + 14} fontSize={13} textAnchor="middle" fill="currentColor">
            reboiler (stage {model.N}) +{num(geo.reboiler.duty_kW, 0)} kW
          </text>
        </g>
        {geo.arrows.map((a) => <Arrow key={a.kind} a={a} />)}
        {/* scale bar: a bar as thick as the arrow of that flow */}
        <g data-part="scale-bar" transform={`translate(24, ${vb.h - 46})`}>
          <rect x={0} y={0} width={40} height={Math.max(1.5, geo.arrowScale.barPx)} fill="currentColor" fillOpacity={0.75} />
          <text x={48} y={Math.max(1.5, geo.arrowScale.barPx) / 2 + 4} fontSize={13} fill="currentColor">
            arrow width of {flowText(geo.arrowScale.barKmolh)} kmol/h
          </text>
        </g>
        {showRating && (
          <text x={24} y={vb.h - 14} fontSize={13} fill="currentColor" data-part="gauge-legend">
            gauge at each rim: approach to flooding, 0 to 1 (a rating)
          </text>
        )}
        {/* legend */}
        <g data-part="legend" transform={`translate(${vb.w - 250}, ${vb.h - 56})`}>
          <foreignObject x={0} y={0} width={220} height={14}>
            <div style={{ width: 220, height: 12, background: gradientCss(RAMP), border: "1px solid currentColor" }} />
          </foreignObject>
          <text x={0} y={28} fontSize={13} fill="currentColor" data-legend="min">{num(legend.min, 1)}{legend.unit === "-" ? "" : ` ${legend.unit}`}</text>
          <text x={220} y={28} fontSize={13} fill="currentColor" textAnchor="end" data-legend="max">{num(legend.max, 1)}{legend.unit === "-" ? "" : ` ${legend.unit}`}</text>
          <text x={0} y={44} fontSize={13} fill="currentColor">{legend.label}</text>
        </g>
        <text x={sh.x + sh.w / 2} y={sh.y + sh.h + 14} fontSize={10} textAnchor="middle" fill="currentColor" fillOpacity={0.6}>
          {model.N - 1} trays numbered 1 to {model.N - 1}, and the reboiler as stage {model.N}{model.totalReflux ? "" : `: ${model.N} equilibrium stages`}
        </text>
      </svg>
      <Text size="xs" c="dimmed" data-caption="figure" mt={4}>
        Colour, arrow widths, duties, flood gauges{geo.trays.some((t) => t.backupFraction !== undefined) ? ", downcomer levels" : ""} and the feed tray are the engine&apos;s numbers for this run
        {!model.totalReflux && feedFlow(model).feedOrigin === "page" ? " (the feed arrow is the page's sum D + B)" : ""}.
        The glass highlight, the bubbles, the exchanger shapes, the pipe runs and the liquid level drawn in the reboiler are decoration.
        {geo.trays.some((t) => t.liquidIsEngine)
          ? " The liquid layer on a tray is the declared weir height plus the engine's weir crest, enlarged four times against the tray spacing."
          : " The liquid layer on a tray is drawn at a constant depth (not the clear-liquid head)."}
        {model.totalReflux ? " The trays have the efficiency the engine computed for them." : " A drawn tray is an equilibrium stage."}
        {!model.hasTraffic && !model.totalReflux && " The stage flows L and V are not published by this model, and none is drawn."}
      </Text>
      <PickCard model={model} pick={pick} />
    </Box>
  );
}

function PickCard({ model, pick }: { model: GlassModel; pick: Pick | null }): JSX.Element {
  if (!pick) return <Text size="sm" c="dimmed" data-pick="none">Pick a tray (click, or Enter on a focused tray; up and down arrows move) to read the engine&apos;s numbers for it.</Text>;
  if (pick.kind === "condenser") {
    const o = model.parts["overhead"], c = model.parts["condensate"], r = model.parts["reflux"];
    return (
      <Box data-pick="condenser" mt="xs">
        <OriginMark of="engine" note="the condenser and the streams around it, as the run published them" />
        <Table withTableBorder fz="xs" w="auto">
          <Table.Tbody>
            <Table.Tr><Table.Td>duty (heat leaves)</Table.Td><Table.Td ff="monospace">{num(model.Q_condenser_kW, 1)} kW</Table.Td></Table.Tr>
            {model.condenserVariant && <Table.Tr><Table.Td>variant</Table.Td><Table.Td>{model.condenserVariant}</Table.Td></Table.Tr>}
            {o && <Table.Tr><Table.Td>overhead vapour</Table.Td><Table.Td ff="monospace">{num(o.F_kmolh, 2)} kmol/h at {num(o.T, 2)} K</Table.Td></Table.Tr>}
            {c && <Table.Tr><Table.Td>condensate</Table.Td><Table.Td ff="monospace">{num(c.F_kmolh, 2)} kmol/h at {num(c.T, 2)} K</Table.Td></Table.Tr>}
            {r && <Table.Tr><Table.Td>reflux</Table.Td><Table.Td ff="monospace">{num(r.F_kmolh, 2)} kmol/h</Table.Td></Table.Tr>}
            <Table.Tr><Table.Td>distillate</Table.Td><Table.Td ff="monospace">{num(model.D, 2)} kmol/h</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
    );
  }
  const s = model.stages[pick.stage - 1];
  if (!s) return <Text size="sm" c="dimmed" data-pick="none">No such stage.</Text>;
  const bal = stageBalance(model, s.stage);
  const cb = s.isFeed ? componentBalance(model) : null;
  return (
    <Box data-pick="stage" data-pick-stage={s.stage} mt="xs">
      <OriginMark of={["engine", "page"]} note={`stage ${s.stage}${s.isFeed ? " (feed)" : ""}${s.isReboiler ? " (reboiler)" : ""}`}
        arithmetic="K = y / x on the two engine numbers of the stage" />
      <Table withTableBorder fz="xs" w="auto">
        <Table.Thead><Table.Tr><Table.Th>component</Table.Th><Table.Th>x</Table.Th><Table.Th>y</Table.Th><Table.Th>K = y/x</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {model.components.map((c) => (
            <Table.Tr key={c}>
              <Table.Td>{c}</Table.Td><Table.Td ff="monospace">{num(s.x[c]!, 4)}</Table.Td>
              <Table.Td ff="monospace">{num(s.y[c]!, 4)}</Table.Td><Table.Td ff="monospace">{num(kValue(s, c) ?? NaN, 3)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" ff="monospace" data-pick-field="T">T = {num(s.T, 2)} K</Text>
      {s.L !== undefined && s.V !== undefined && (
        <Text size="xs" ff="monospace" data-pick-field="traffic">L = {num(s.L, 2)}, V = {num(s.V, 2)} kmol/h; stage balance residual {num(bal ?? NaN, 6)} kmol/h</Text>
      )}
      {s.rating && (
        <Text size="xs" ff="monospace" data-pick-field="rating">
          rating: flood approach {num(s.rating.floodApproach, 3)}, dP {num(s.rating.dP_Pa, 0)} Pa, downcomer backup {num(s.rating.h_backup_mm, 1)} mm, sigma {num(s.rating.sigma * 1000, 2)} mN/m
          {s.rating.weeps !== undefined ? (s.rating.weeps ? ", WEEPS" : ", no weeping") : ""}
        </Text>
      )}
      {s.isFeed && model.feed.q !== undefined && (
        <Text size="xs" ff="monospace" data-pick-field="q">feed quality q = {num(model.feed.q, 4)}
          {model.feed.T_bubble !== undefined ? `; bubble ${num(model.feed.T_bubble, 2)} K` : ""}
          {model.feed.T_dew !== undefined ? `, dew ${num(model.feed.T_dew, 2)} K` : ""}</Text>
      )}
      {cb && (
        <Text size="xs" ff="monospace" data-pick-field="balance">
          overall: {cb.map((r) => `${r.component} in ${num(r.in_kmolh, 3)} out ${num(r.out_kmolh, 3)}`).join("; ")} kmol/h
        </Text>
      )}
      {s.isReboiler && <Text size="xs" ff="monospace" data-pick-field="reboiler">reboiler duty {num(model.Q_reboiler_kW, 1)} kW, boil-up {num(model.V_boilup_kmolh, 2)} kmol/h</Text>}
    </Box>
  );
}
