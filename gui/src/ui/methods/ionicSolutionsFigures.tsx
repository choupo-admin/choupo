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
  ionicSolutionsFigures -- the two figures of the chapter `ionic-solutions` (BACKLOG
  C1030): the five species on one logarithmic axis, which separates the ions that
  carry the charge from those that carry the pH, and the ion with the cloud of
  opposite charge that makes its activity smaller than its molality.  Every number
  is the run's or a return of ionicSolutionsFacts; pixel positions only.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { SPECIES, activity, hydroxideExcess, type Solution, type SpeciesId } from "./ionicSolutionsFacts.js";

const INK = "var(--mantine-color-text)", DIM = "var(--mantine-color-dimmed)", LINE = "var(--mantine-color-default-border)";
const F = 12;

function T({ x, y, children, anchor = "start", fill = INK, bold = false, size = F }: {
  x: number; y: number; children: React.ReactNode; anchor?: "start" | "middle" | "end"; fill?: string; bold?: boolean; size?: number;
}): JSX.Element {
  return <text x={x} y={y} textAnchor={anchor} fontSize={size} fill={fill} fontWeight={bold ? 700 : undefined}>{children}</text>;
}

function Panel({ w, h, label, children }: { w: number; h: number; label: string; children: React.ReactNode }): JSX.Element {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ display: "block", flex: `1 1 ${Math.min(w, 320)}px`, maxWidth: w, width: "100%" }} role="img" aria-label={label}>
      <title>{label}</title>
      {children}
    </svg>
  );
}
function Figure({ id, caption, mark, children }: { id: string; caption: string; mark?: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box data-figure={id}>
      {mark}
      <Box style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "flex-start" }}>{children}</Box>
      <Text size="sm" c="dimmed" mt={6} maw={760} data-figure-caption="">{caption}</Text>
    </Box>
  );
}

const PLUS = "var(--mantine-color-red-6)", MINUS = "var(--mantine-color-blue-6)", NONE = "var(--mantine-color-gray-6)";
const g3 = (v: number): string => String(Number(v.toPrecision(3)));
/** A number with its power of ten: 1.21 × 10⁻⁷. */
const sci = (v: number): string => {
  const [m, e] = v.toExponential(2).split("e") as [string, string];
  return `${m} × 10${[...String(Number(e))].map((c) => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]!)).join("")}`;
};
const NAME: Readonly<Record<SpeciesId, string>> = { Na: "Na⁺", Cl: "Cl⁻", H: "H⁺", OH: "OH⁻", HClaq: "HCl(aq)" };
/** The decades of the axis: from 1e-9 to 1 mol/kg. */
const LOW = -9, HIGH = 0;
export const AXIS_X = { left: 66, right: 376 } as const;
export const xOf = (m: number): number => AXIS_X.left + ((Math.log10(m) - LOW) / (HIGH - LOW)) * (AXIS_X.right - AXIS_X.left);

export function SpeciesScaleFigure({ s, mark }: { s: Solution | null; mark?: React.ReactNode }): JSX.Element | null {
  if (!s) return null;
  const rows = SPECIES.map((sp, i) => ({ sp, y: 62 + i * 36 + (i > 1 ? 22 : 0) })), foot = 262;
  return (
    <Figure id="species-scale" mark={mark}
      caption={`Molality of the five species of the run on a logarithmic axis, one division for each factor of ten. The salt fixes the two ions at the right, and with them the ionic strength. The pH is decided at the left, where the amounts are ${sci(s.m.Na / s.m.H)} times smaller: electroneutrality has to hold there as well, and it asks for ${sci(hydroxideExcess(s))} mol/kg more hydroxide than hydrogen ion, the amount of chloride that the neutral pair has taken. On this axis the two points almost coincide.`}>
      <Panel w={400} h={306} label={`Molalities of the sodium and chloride ions near ${g3(s.m.Na)} mol per kilogram, of the hydrogen and hydroxide ions near ${sci(s.m.H)}, and of the neutral pair at ${sci(s.m.HClaq)}, on a logarithmic axis`}>
        {Array.from({ length: HIGH - LOW + 1 }, (_, i) => LOW + i).map((d) => (
          <g key={d}><line x1={xOf(10 ** d)} x2={xOf(10 ** d)} y1={28} y2={foot} stroke={LINE} />{d % 3 === 0 && <T x={xOf(10 ** d)} y={foot + 18} anchor="middle" fill={DIM}>{d === 0 ? "1" : <>10<tspan dy={-5} fontSize={9}>{`−${-d}`}</tspan></>}</T>}</g>
        ))}
        <T x={(AXIS_X.left + AXIS_X.right) / 2} y={foot + 38} anchor="middle" fill={DIM}>molality, mol per kg of water (logarithmic)</T>
        <T x={6} y={22} bold>the salt: the charge and the ionic strength</T><T x={6} y={140} bold>the water: the pH</T>
        {rows.map(({ sp, y }) => {
          const x = xOf(s.m[sp.id]), c = sp.z > 0 ? PLUS : sp.z < 0 ? MINUS : NONE, left = x > 240;
          return <g key={sp.id} data-species={sp.id}><T x={6} y={y + 4} fill={c}>{NAME[sp.id]}</T><line x1={AXIS_X.left} x2={x} y1={y} y2={y} stroke={c} strokeWidth={2} /><circle cx={x} cy={y} r={5.5} fill={c} />
            <T x={left ? x - 12 : x + 12} y={left ? y - 7 : y + 4} anchor={left ? "end" : "start"}>{s.m[sp.id] < 0.001 ? sci(s.m[sp.id]) : g3(s.m[sp.id])}</T></g>;
        })}
      </Panel>
    </Figure>
  );
}

/** Fixed places of a sketch: an ion of the cloud, its charge and its place around the center, pixels. */
const CLOUD: readonly (readonly [1 | -1, number, number])[] = [
  [-1, -30, -14], [-1, 27, -22], [-1, 6, 33], [-1, -20, 26], [-1, 36, 12], [1, -52, 18], [-1, -8, -36], [1, 48, -38], [1, 30, 48], [1, -44, -44],
];
function Ion({ x, y, z, r = 8 }: { x: number; y: number; z: 1 | -1; r?: number }): JSX.Element {
  const c = z > 0 ? PLUS : MINUS;
  return <g data-ion={z}><circle cx={x} cy={y} r={r} fill={c} fillOpacity={0.25} stroke={c} strokeWidth={1.5} /><path d={z > 0 ? `M${x - 4},${y} L${x + 4},${y} M${x},${y - 4} L${x},${y + 4}` : `M${x - 4},${y} L${x + 4},${y}`} stroke={c} strokeWidth={1.8} /></g>;
}

/** Pixels of a bar for an activity equal to the molality. */
export const FULL = 160;

export function IonCloudFigure({ s, mark }: { s: Solution | null; mark?: React.ReactNode }): JSX.Element | null {
  if (!s) return null;
  const sides = [
    { id: "ideal", x: 96, title: "no interaction", bar: 1, says: `activity ${g3(s.m.Na)}` },
    { id: "cloud", x: 296, title: "with its cloud", bar: s.gamma.Na, says: `activity ${g3(activity(s, "Na"))}` },
  ];
  return (
    <Figure id="ion-cloud" mark={mark}
      caption={`A sodium ion at ${g3(s.m.Na)} mol/kg. Left, the ideal solution: the ion feels no other ion and its activity is its molality. Right, the ion attracts opposite charge and repels its own, so that on average a cloud of net negative charge surrounds it and lowers its chemical potential: its activity is ${g3(s.gamma.Na)} times its molality. The bars are to scale with the coefficient of the run; the ions, their number and their distances are a sketch.`}>
      <Panel w={400} h={236} label={`An ion alone, whose activity equals its molality, beside the same ion with a cloud of opposite charge around it, whose activity is ${g3(s.gamma.Na)} of its molality`}>
        {sides.map((q) => (
          <g key={q.id} data-side={q.id}>
            <T x={q.x} y={16} anchor="middle" bold>{q.title}</T>
            {q.id === "cloud" && <circle cx={q.x} cy={94} r={48} fill={MINUS} fillOpacity={0.1} stroke={MINUS} strokeDasharray="3 4" />}
            {q.id === "cloud" && CLOUD.map(([z, dx, dy], i) => <Ion key={i} x={q.x + dx} y={94 + dy} z={z} />)}
            <Ion x={q.x} y={94} z={1} r={13} />
            <rect x={q.x - FULL / 2} y={172} width={FULL} height={16} fill="none" stroke={DIM} strokeDasharray="3 3" /><rect data-bar={q.id} x={q.x - FULL / 2} y={172} width={FULL * q.bar} height={16} fill={PLUS} fillOpacity={0.45} />
            <T x={q.x} y={206} anchor="middle">{q.says}</T>
          </g>
        ))}
        <line x1={196} x2={196} y1={8} y2={210} stroke={LINE} /><T x={196} y={230} anchor="middle" fill={DIM}>dashed outline: the molality, {g3(s.m.Na)} mol/kg</T>
      </Panel>
    </Figure>
  );
}
