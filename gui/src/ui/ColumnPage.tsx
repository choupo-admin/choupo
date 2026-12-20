/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * ColumnPage -- the first page of a column's internals (C589): the whole column
 * system drawn once, at fixed places, with the stream table under it.  What is
 * drawn and where is case/columnPage.ts; here are only ink, units and the
 * pointer.  Equipment is in ink; a stream wears its PHASE colour and the
 * flowsheet's width rule (1 + 5 sqrt(m/m_max)); a utility is dashed in its
 * duty's colour.  The sheet is never drawn under its own size, so no label
 * falls below the minimum text size: a narrow window scrolls it.
 */
import { Box, ScrollArea, Table, Text, useComputedColorScheme } from "@mantine/core";
import { useState, type CSSProperties } from "react";

import {
  columnPage, DRUM, SHEET, TOWER, XR,
  type ColumnPage as Page, type ColumnPageInput, type PageStream, type Pt,
} from "../case/columnPage.js";
import { DUTY_TIER_COLOUR } from "../case/dutySign.js";
import { dutyText } from "../case/resultUnits.js";
import {
  flowBasis, flowLabel, flowUnitForBasis, formatFlow, formatPressure, formatSig, formatTemperature,
  pressureLabel, temperatureLabel, type DisplayPrefs,
} from "../state/displayUnits.js";
import { useStore } from "../state/store.js";
import { classifyPhase, inkFor, PHASE_GLYPH, PHASE_LABEL, phaseColor } from "./plotting/palette.js";

const INK = "var(--mantine-color-text)";
const DIM = "var(--mantine-color-dimmed)";
const PAPER = "light-dark(var(--mantine-color-white), var(--mantine-color-dark-8))";
const ACCENT = "var(--mantine-color-accent-4)";

const phaseOf = (s: PageStream) => (s.state
  ? classifyPhase({ ...s.state, F_mass: s.mass }) : undefined);
const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** Flow in the reader's unit; a utility has only a mass flow, so it is shown in a mass unit. */
function flowText(s: PageStream, u: DisplayPrefs["flow"]): string {
  const unit = s.tier ? flowUnitForBasis(u, "mass") : u;
  const v = flowBasis(unit) === "mass" ? s.mass : s.state?.F;
  return v === undefined ? "—" : `${formatFlow(v, unit)} ${flowLabel(unit)}`;
}
const tempText = (K: number | undefined, p: DisplayPrefs) =>
  (K === undefined ? "—" : `${formatTemperature(K, p.temperature)} ${temperatureLabel(p.temperature)}`);

/** A pipe: the polyline stopped short of its arrowhead, the head, and a wide hit area. */
function Pipe({ pts, color, width, dash, on }: { pts: Pt[]; color: string; width: number; dash?: boolean; on: boolean }) {
  const [x1, y1] = pts[pts.length - 1]!, [x0, y0] = pts[pts.length - 2]!;
  const len = 7 + 1.3 * width, half = 3.5 + 0.8 * width;
  const ux = Math.sign(x1 - x0), uy = Math.sign(y1 - y0);
  const bx = x1 - ux * len, by = y1 - uy * len;
  const line = [...pts.slice(0, -1), [bx, by]].map((p) => p.join(",")).join(" ");
  return (
    <g style={on ? { filter: `drop-shadow(0 0 3px ${ACCENT})` } : undefined}>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="transparent" strokeWidth={18} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={width + (on ? 1 : 0)}
        strokeLinejoin="round" {...(dash ? { strokeDasharray: "5 3" } : {})} />
      <polygon fill={color}
        points={`${x1},${y1} ${bx - uy * half},${by - ux * half} ${bx + uy * half},${by + ux * half}`} />
    </g>
  );
}

function Label({ s, color, prefs, hasRun }: { s: PageStream; color: string; prefs: DisplayPrefs; hasRun: boolean }) {
  const { x, y, end, compact } = s.label;
  const ph = phaseOf(s);
  const lift = s.tier ? 0 : 7 + (compact || !hasRun ? 0 : 15);
  const numbers = !hasRun ? null : s.tier ? flowText(s, prefs.flow)
    : s.state ? `${flowText(s, prefs.flow)} · ${tempText(s.state.T, prefs)}` : "—";
  const name = clip(s.name, 20);
  return (
    <g textAnchor={end ? "end" : "start"}>
      <text x={x} y={y - lift - (s.tier ? 15 : 0)} fontSize={13} fontWeight={600} fill={INK}>
        <title>{s.detail ?? s.name}</title>
        {s.tier && <tspan fill={color}>{s.tier === "heating" ? "♨ " : "❄ "}</tspan>}
        {name}
        {ph && <tspan fill={color} fontWeight={700} dx={6}>{PHASE_GLYPH[ph]}</tspan>}
        {s.stage !== undefined && <tspan fill={DIM} fontWeight={400} fontSize={12} dx={8}>stage {s.stage}</tspan>}
      </text>
      {numbers && !compact && <text x={x} y={y - (s.tier ? 0 : 7)} fontSize={12.5} fill={INK}>{numbers}</text>}
    </g>
  );
}

function Exchanger({ cx, cy, on }: { cx: number; cy: number; on: boolean }) {
  return (
    <g>
      {on && <circle cx={cx} cy={cy} r={XR + 5} fill="none" stroke={ACCENT} strokeWidth={2} />}
      <circle cx={cx} cy={cy} r={XR} fill={PAPER} stroke={INK} strokeWidth={1.6} />
      <polyline fill="none" stroke={INK} strokeWidth={1.6} strokeLinejoin="round"
        points={`${cx - 9},${cy - 22} ${cx - 9},${cy - 7} ${cx + 8},${cy} ${cx - 9},${cy + 7} ${cx - 9},${cy + 22}`} />
    </g>
  );
}

function Tower() {
  const { x0, x1, top, bottom } = TOWER, r = 16, w = x1 - x0;
  const body = `M${x0},${top + r} Q${x0},${top} ${x0 + w / 2},${top} Q${x1},${top} ${x1},${top + r}`
    + ` V${bottom - r} Q${x1},${bottom} ${x0 + w / 2},${bottom} Q${x0},${bottom} ${x0},${bottom - r} Z`;
  return (
    <g>
      <path d={body} fill={PAPER} stroke={INK} strokeWidth={1.8} />
      {/* trays as a picture: their number is in the facts, not here */}
      {Array.from({ length: 15 }, (_, i) => top + 22 + i * (bottom - top - 44) / 14).map((y, i) => (
        <line key={y} x1={x0 + (i % 2 ? 10 : 1)} x2={x1 - (i % 2 ? 1 : 10)} y1={y} y2={y} stroke={DIM} strokeWidth={1} opacity={0.55} />
      ))}
    </g>
  );
}

function Receiver({ r, liquid }: { r: NonNullable<Page["receiver"]>; liquid: string }) {
  const { x0, x1, y0, y1 } = DRUM, w = x1 - x0, h = y1 - y0, mid = (y0 + y1) / 2;
  return (
    <g>
      <clipPath id="cp-drum"><rect x={x0} y={y0} width={w} height={h} rx={14} /></clipPath>
      <rect x={x0} y={y0} width={w} height={h} rx={14} fill={PAPER} />
      <g clipPath="url(#cp-drum)">
        {r.kind === "decanter"
          ? <><rect x={x0} y={y0} width={w} height={h / 2} fill={liquid} opacity={0.14} />
              <rect x={x0} y={mid} width={w} height={h / 2} fill={liquid} opacity={0.34} />
              <line x1={x0} x2={x1} y1={mid} y2={mid} stroke={INK} strokeWidth={1} strokeDasharray="4 3" /></>
          : <rect x={x0} y={mid} width={w} height={h / 2} fill={liquid} opacity={0.25} />}
      </g>
      <rect x={x0} y={y0} width={w} height={h} rx={14} fill="none" stroke={INK} strokeWidth={1.6} />
      {r.kind === "decanter"
        ? <text x={(x0 + x1) / 2 + 14} y={y0 - 6} fontSize={13} fill={INK}>Decanter</text>
        : <text x={(x0 + x1) / 2} y={y0 + 16} fontSize={13} textAnchor="middle" fill={INK}>Reflux drum</text>}
      {r.layers?.map((t, i) => (
        <text key={t} x={(x0 + x1) / 2} y={y0 + 15 + i * h / 2} fontSize={11.5} textAnchor="middle" fill={INK}>{clip(t, 24)}</text>
      ))}
    </g>
  );
}

export function ColumnPage({ input, part }: { input: ColumnPageInput; part?: string | null }) {
  const prefs = useStore((st) => st.displayPrefs);
  const ui = useComputedColorScheme("light");
  const page = columnPage(input);
  const [picked, setPicked] = useState<string | null>(part ? `${part}Utility` : null);
  const [hover, setHover] = useState<string | null>(null);
  if (!page) return null;
  const active = hover ?? picked;

  const max = Math.max(0, ...page.streams.map((s) => (s.tier ? 0 : s.mass ?? 0)));
  const colourOf = (s: PageStream) => {
    if (s.tier) return inkFor(DUTY_TIER_COLOUR[s.tier], ui);
    const ph = phaseOf(s);
    return ph ? phaseColor(ph, prefs.colorScheme, ui) : DIM;
  };
  const point = (id: string) => ({
    onMouseEnter: () => setHover(id), onMouseLeave: () => setHover(null),
    onClick: () => setPicked((p) => (p === id ? null : id)),
  });
  const { stages, R, P, partial } = page.facts;
  const facts = [
    stages !== undefined ? `${stages} stages${partial ? ", stage 1 is the condenser" : ""}` : null,
    R !== undefined ? `reflux ratio ${formatSig(R)}` : null,
    P ? `P ${formatPressure(P[0], prefs.pressure)}${formatPressure(P[1], prefs.pressure) === formatPressure(P[0], prefs.pressure)
      ? "" : ` top, ${formatPressure(P[1], prefs.pressure)} bottom`} ${pressureLabel(prefs.pressure)}` : null,
  ].filter((t): t is string => t !== null);

  //  Why something is absent is said above the drawing; what a utility does not publish, below the table.
  const said = page.notes.filter((n) => !/utility/.test(n));
  //  As large as the window allows with a few table rows in view, never under 1:1.
  const size: CSSProperties = {
    display: "block", margin: "0 auto", minWidth: SHEET.w,
    width: `min(100%, 1400px, max(${SHEET.w}px, calc((var(--choupo-vh) - 270px) * ${SHEET.w / SHEET.h})))`,
  };
  return (
    <ScrollArea h="100%" type="auto" scrollbars="y">
      <Box px="md" py="xs" data-testid="column-page" ff="Inter, sans-serif">
        {said.map((n) => <Text key={n} size="sm" ta="center" mb={4}>{n}</Text>)}
        <ScrollArea type="auto">
          <svg viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} style={size} role="group"
            aria-label={`${input.name}: the column with its condenser, reflux, reboiler and utilities`}>
            <text x={20} y={26} fontSize={15} fontWeight={700} fill={INK}>{clip(input.name, 26)}</text>
            {facts.map((t, i) => <text key={t} x={20} y={46 + 17 * i} fontSize={12.5} fill={DIM}>{t}</text>)}
            {page.streams.map((s) => (
              <g key={s.id} data-stream={s.id} style={{ cursor: "pointer" }} {...point(s.id)}>
                {s.pipes.map((pts, i) => (
                  <Pipe key={i} pts={pts} color={colourOf(s)} dash={!!s.tier} on={active === s.id}
                    width={s.tier || s.mass === undefined || !(max > 0) ? 1.5 : 1 + 5 * Math.sqrt(s.mass / max)} />
                ))}
                <Label s={s} color={colourOf(s)} prefs={prefs} hasRun={page.hasRun} />
              </g>
            ))}
            <Tower />
            {page.exchangers.map((e) => (
              <g key={e.part} style={{ cursor: "pointer" }} {...point(`${e.part}Utility`)}>
                <Exchanger cx={e.cx} cy={e.cy} on={active === `${e.part}Utility`} />
                <text x={e.cx + 32} y={e.part === "condenser" ? e.cy + 27 : e.cy - 33} fontSize={13} fill={INK}>{e.title}</text>
                {page.hasRun && (
                  <text x={e.cx + 32} y={e.part === "condenser" ? e.cy + 43 : e.cy - 17} fontSize={12.5} fill={INK}>
                    {e.duty !== undefined ? `Q = ${dutyText(e.duty, 1, prefs)}` : "Q = —"}
                  </text>
                )}
              </g>
            ))}
            {page.receiver && <Receiver r={page.receiver} liquid={phaseColor("liquid", prefs.colorScheme, ui)} />}
            {page.returnHeater && (
              <g>
                <circle cx={530} cy={178} r={10} fill={PAPER} stroke={INK} strokeWidth={1.4} />
                <path d="M524,183 L527,173 L533,183 L536,173" fill="none" stroke={INK} strokeWidth={1.3} />
                <text x={530} y={204} fontSize={12.5} textAnchor="middle" fill={INK}>
                  {`return heater, ${dutyText(page.returnHeater.Q_kW, 1, prefs)}, to ${tempText(page.returnHeater.T_whole, prefs)}`}
                </text>
              </g>
            )}
          </svg>
        </ScrollArea>
        {page.hasRun && <StreamRows page={page} prefs={prefs} active={active} colourOf={colourOf} point={point} />}
        {page.notes.filter((n) => !said.includes(n)).map((n) => <Text key={n} size="xs" c="dimmed" mt={4}>{n}</Text>)}
      </Box>
    </ScrollArea>
  );
}

/** Every stream of the drawing, one row each, in the order of the plant. */
function StreamRows({ page, prefs, active, colourOf, point }: {
  page: Page; prefs: DisplayPrefs; active: string | null; colourOf: (s: PageStream) => string;
  point: (id: string) => { onMouseEnter: () => void; onMouseLeave: () => void; onClick: () => void };
}) {
  const comps = [...new Set(page.streams.flatMap((s) => Object.keys(s.state?.composition ?? {})))];
  const molar = flowUnitForBasis(prefs.flow, "molar"), mass = flowUnitForBasis(prefs.flow, "mass");
  const num = (t: string | undefined, key: string) => <Table.Td key={key} ta="right">{t ?? "—"}</Table.Td>;
  //  The name stays in view while a many-component table scrolls sideways.
  const pin: CSSProperties = { position: "sticky", left: 0, zIndex: 1,
    background: "light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-7))" };
  return (
    <ScrollArea type="auto" scrollbars="x" offsetScrollbars>
    <Table withTableBorder fz={12} verticalSpacing={3} horizontalSpacing={8} mt={6} data-testid="column-page-table"
      style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      <Table.Thead><Table.Tr>
        <Table.Th style={pin}>stream</Table.Th><Table.Th>from → to</Table.Th><Table.Th>phase</Table.Th>
          <Table.Th ta="right">F [{flowLabel(molar)}]</Table.Th><Table.Th ta="right">mass [{flowLabel(mass)}]</Table.Th>
          <Table.Th ta="right">T [{temperatureLabel(prefs.temperature)}]</Table.Th>
          <Table.Th ta="right">P [{pressureLabel(prefs.pressure)}]</Table.Th>
          <Table.Th ta="right" title="vapour fraction">vap. frac.</Table.Th>
          {comps.map((c) => <Table.Th key={c} ta="right" title={`mole fraction of ${c}`}>x {c}</Table.Th>)}
      </Table.Tr></Table.Thead>
      <Table.Tbody>
        {page.streams.map((s) => {
          const ph = phaseOf(s), st = s.state;
          return (
            <Table.Tr key={s.id} {...point(s.id)} data-active={active === s.id || undefined}
              style={{ cursor: "pointer", ...(active === s.id ? { background: "var(--mantine-color-default-hover)" } : {}) }}>
              <Table.Td fw={600} style={active === s.id ? { ...pin, boxShadow: `inset 3px 0 0 ${ACCENT}` } : pin}>{s.name}</Table.Td>
              <Table.Td c="dimmed">{s.from} → {s.to}</Table.Td>
              <Table.Td style={{ color: colourOf(s) }}>{s.tier ?? (ph ? PHASE_LABEL[ph] : "—")}</Table.Td>
                {num(st && formatFlow(st.F, molar), "F")}
                {num(s.mass !== undefined ? formatFlow(s.mass, mass) : undefined, "m")}
                {num(st && formatTemperature(st.T, prefs.temperature), "T")}
                {num(st && formatPressure(st.P, prefs.pressure), "P")}
                {num(st?.vf !== undefined ? formatSig(st.vf) : undefined, "vf")}
                {comps.map((c) => num(st?.composition?.[c] !== undefined ? formatSig(st.composition[c]!) : undefined, c))}
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
    </ScrollArea>
  );
}
