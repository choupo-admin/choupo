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
  solidLiquidSeparationFigures -- the seven figures of the chapter
  `solid-liquid-separation` (BACKLOG C1033, part 4): the forces on a settling
  particle, the batch settling test over its curve and the tangent
  construction, sections of a thickener, a tubular bowl, a disc stack and a
  hydrocyclone, and the cut size of the machines against flow.  A figure is
  one or two panels that stand side by side and stack on a narrow screen.
  They compute pixel positions only; every value is handed in or read from
  solidLiquidSeparationFacts.
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import {
  BOWL, CYCLONE, DISC, FLOWS, LAYERS, MEASURED, TANK, THICK, cutAt, cycloneFlow, diameter, fallSpeed, g3, g4, m3h, middleRadius,
  pathRadius, pct, perHour, stokesLimit, tph, whole, type ThickView,
} from "./solidLiquidSeparationFacts.js";

export const INK = "var(--mantine-color-dimmed)";
export const LINE = "var(--mantine-color-default-border)";
export const BLUE = "var(--mantine-color-blue-6)", ORANGE = "var(--mantine-color-orange-6)", TEAL = "var(--mantine-color-teal-6)", RED = "var(--mantine-color-red-6)";
export const F = 12;
export const SMALL = { fontSize: F, fill: INK } as const;
export const TEXT = { fontSize: F, fill: "currentColor" } as const;
export const BOLD = { ...TEXT, fontWeight: 700 } as const;

export type Pt = readonly [number, number];
export const path = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

export interface Key { text: string; colour: string; dash?: string; dot?: boolean }
export function Figure({ id, caption, legend, children }: { id: string; caption: string; legend?: readonly Key[]; children: React.ReactNode }): JSX.Element {
  return (
    <Box data-figure={id}>
      <Box style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "flex-start" }}>{children}</Box>
      {legend && (
        <Box style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px", fontSize: F, color: INK, marginTop: 4 }}>
          {legend.map((l) => (
            <span key={l.text}><svg width={22} height={10} style={{ verticalAlign: "middle", marginRight: 4 }}>
              {l.dot ? <circle cx={11} cy={5} r={4} fill="none" stroke={l.colour} strokeWidth={1.8} />
                : <line x1={0} x2={22} y1={5} y2={5} stroke={l.colour} strokeWidth={2} strokeDasharray={l.dash} />}</svg>{l.text}</span>
          ))}
        </Box>
      )}
      <Box data-figure-caption="" style={{ margin: "4px 0 0", fontSize: F, color: INK, maxWidth: 760 }}>{caption}</Box>
    </Box>
  );
}
export function Panel({ w, h, label, children }: { w: number; h: number; label: string; children: React.ReactNode }): JSX.Element {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ display: "block", flex: `1 1 ${Math.min(w, 330)}px`, maxWidth: w, width: "100%" }} role="img" aria-label={label}>
      <title>{label}</title>
      {children}
    </svg>
  );
}
/** One arrow head per colour; the ids carry the panel's name so that two figures on a page keep their own. */
export function Heads({ id, colours }: { id: string; colours: Record<string, string> }): JSX.Element {
  return <defs>{Object.entries(colours).map(([k, c]) => (
    <marker key={k} id={`${id}-${k}`} markerWidth="9" markerHeight="9" refX="7.5" refY="4.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0.5 L8.5,4.5 L0,8.5 z" fill={c} /></marker>
  ))}</defs>;
}

export interface Axis { of: (v: number) => number; ticks: readonly number[]; minor: readonly number[] }
export interface Frame { left: number; right: number; top: number; bottom: number }
export const linear = (lo: number, hi: number, a: number, b: number, n = 5): Axis => ({ of: (v) => a + ((v - lo) / (hi - lo)) * (b - a), ticks: niceTicks(lo, hi, n), minor: [] });
export function logarithmic(lo: number, hi: number, a: number, b: number): Axis {
  const l = Math.log10(lo), h = Math.log10(hi), ticks: number[] = [], minor: number[] = [];
  for (let d = Math.floor(l); d <= Math.ceil(h); d++)
    for (let m = 1; m < 10; m++) {
      const v = Number((m * 10 ** d).toPrecision(6));
      if (v >= lo * 0.999 && v <= hi * 1.001) (m === 1 ? ticks : minor).push(v);
    }
  return { of: (v) => a + ((Math.log10(v) - l) / (h - l)) * (b - a), ticks, minor };
}
export function Axes({ f, x, y, xLabel, yLabel, yText = String }: { f: Frame; x: Axis; y: Axis; xLabel: string; yLabel: string; yText?: (v: number) => string }): JSX.Element {
  return (
    <g>
      {y.ticks.map((v) => (
        <g key={v}><line x1={f.left} x2={f.right} y1={y.of(v)} y2={y.of(v)} stroke={LINE} strokeDasharray="2 4" />
          <text x={f.left - 6} y={y.of(v) + 4} textAnchor="end" {...SMALL}>{yText(v)}</text></g>
      ))}
      {y.minor.map((v) => <line key={v} x1={f.left - 3} x2={f.left} y1={y.of(v)} y2={y.of(v)} stroke={INK} />)}
      <path d={`M${f.left},${f.top} L${f.left},${f.bottom} L${f.right},${f.bottom}`} fill="none" stroke={INK} />
      {x.minor.map((v) => <line key={v} x1={x.of(v)} x2={x.of(v)} y1={f.bottom} y2={f.bottom + 3} stroke={INK} />)}
      {x.ticks.map((v) => (
        <g key={v}><line x1={x.of(v)} x2={x.of(v)} y1={f.bottom} y2={f.bottom + 6} stroke={INK} />
          <text x={x.of(v)} y={f.bottom + 19} textAnchor="middle" {...SMALL}>{v}</text></g>
      ))}
      <text x={(f.left + f.right) / 2} y={f.bottom + 36} textAnchor="middle" {...SMALL}>{xLabel}</text>
      <text x={4} y={f.top - 10} {...SMALL}>{yLabel}</text>
    </g>
  );
}

// ---- (a) the forces, and the velocity that balances them ------------------------------------

export function ForcesFigure(): JSX.Element {
  const k = DISC.kpis, unit = 100, up = (unit * k.rho_liquid) / k.rho_solid, drag = unit - up, cx = 96, cy = 128, r = 24;
  const f: Frame = { left: 56, right: 346, top: 34, bottom: 214 };
  const x = logarithmic(1, 1000, f.left, f.right), y = logarithmic(0.001, 100, f.bottom, f.top);
  const lim = stokesLimit(), mh = (d: number): number => perHour(fallSpeed(d));
  return (
    <Figure id="forces"
      caption="Left: at constant speed the drag and the buoyancy together balance the weight; the arrows are drawn in proportion for calcite in water. Right: the settling velocity of calcite in water at 25 °C by Stokes' law, up to the size where the Reynolds number reaches 1.">
      <Panel w={260} h={262} label="A sphere that settles: the weight points down, the buoyancy and the drag point up and add up to the weight">
        <Heads id="sls-f" colours={{ w: RED, b: BLUE, d: ORANGE, v: INK }} />
        <circle cx={cx} cy={cy} r={r} fill={INK} fillOpacity={0.18} stroke="currentColor" strokeWidth={1.6} />
        <line x1={cx} x2={cx} y1={cy + r} y2={cy + r + unit} stroke={RED} strokeWidth={3} markerEnd="url(#sls-f-w)" />
        <text x={cx + 10} y={cy + r + unit - 8} fontSize={F} fill={RED}>weight</text>
        <line x1={cx - 11} x2={cx - 11} y1={cy - r + 3} y2={cy - r + 3 - up} stroke={BLUE} strokeWidth={3} markerEnd="url(#sls-f-b)" />
        <text x={cx - 20} y={cy - r - up + 6} textAnchor="end" fontSize={F} fill={BLUE}>buoyancy</text>
        <line x1={cx + 11} x2={cx + 11} y1={cy - r + 3} y2={cy - r + 3 - drag} stroke={ORANGE} strokeWidth={3} markerEnd="url(#sls-f-d)" />
        <text x={cx + 20} y={cy - r - drag + 8} fontSize={F} fill={ORANGE}>drag of the liquid</text>
        <line x1={196} x2={196} y1={cy - 24} y2={cy + 28} stroke={INK} strokeWidth={1.4} markerEnd="url(#sls-f-v)" />
        <text x={204} y={cy - 6} {...SMALL}>settling</text><text x={204} y={cy + 9} {...SMALL}>velocity</text>
      </Panel>
      <Panel w={360} h={262} label={`Settling velocity of calcite in water against particle size on logarithmic axes, a straight line that ends at ${g3(lim)} micrometers`}>
        <Axes f={f} x={x} y={{ ...y, minor: [], ticks: y.ticks }} xLabel="diameter of the particle, µm (logarithmic)" yLabel="settling velocity, m/h (logarithmic)" />
        <rect x={x.of(lim)} y={f.top} width={f.right - x.of(lim)} height={f.bottom - f.top} fill={INK} fillOpacity={0.12} />
        <path d={path([[x.of(1), y.of(mh(1))], [x.of(lim), y.of(mh(lim))]])} stroke={TEAL} strokeWidth={2.2} fill="none" />
        {[1, 10, 50].map((d) => <circle key={d} cx={x.of(d)} cy={y.of(mh(d))} r={3.5} fill={TEAL} />)}
        <text x={x.of(lim) + 6} y={f.top + 16} {...SMALL}>Reynolds</text><text x={x.of(lim) + 6} y={f.top + 31} {...SMALL}>above 1</text>
        <text x={x.of(lim) - 8} y={f.bottom - 10} textAnchor="end" {...SMALL}>limit {g3(lim)} µm</text>
      </Panel>
    </Figure>
  );
}

// ---- (b) the batch settling test --------------------------------------------------------------

/** The curve through the readings, with the slope of the run at each of them (cubic between two readings). */
function settlingCurve(upTo: number): Pt[] {
  const out: Pt[] = [];
  LAYERS.forEach((a, i) => {
    const b = LAYERS[i + 1];
    if (!b || a.t >= upTo) return;
    const h = b.t - a.t;
    for (let j = 0; j <= 16; j++) {
      const s = j / 16, s2 = s * s, s3 = s2 * s;
      out.push([a.t + s * h, (2 * s3 - 3 * s2 + 1) * a.H - (s3 - 2 * s2 + s) * h * a.v + (3 * s2 - 2 * s3) * b.H - (s3 - s2) * h * b.v]);
    }
  });
  return out;
}

export function SettlingTestFigure({ view }: { view: ThickView }): JSX.Element {
  const W = 400, H = 478, left = 46, right = 390, hour = 3600, k = THICK.kpis;
  const f: Frame = { left, right, top: 212, bottom: 430 };
  const x = linear(0, 5.4, left, right), y = linear(0, 0.4, f.bottom, f.top, 4);
  const base = 150, px = 118 / k.testH0_m, cw = 34;
  const shown = LAYERS.filter((l) => [0, 1, 1.75, 5].includes(l.t / hour));
  const tc = k.compressionTime_s / hour, tu = view.tu / hour, Hi = k.tangentIntercept_Hi_m;
  const below = view.Hu < 0.12;
  const zone = (i: number): readonly [number, string, string][] => {   // share of the solids' height, opacity from top to bottom
    if (i === 0) return [[1, "0.3", "0.3"]];
    if (i === 1) return [[0.45, "0.3", "0.3"], [0.3, "0.3", "0.6"], [0.25, "0.85", "0.85"]];
    if (i === 2) return [[0.35, "0.45", "0.65"], [0.65, "0.85", "0.85"]];
    return [[1, "0.85", "0.85"]];
  };
  return (
    <Figure id="settling-test"
      legend={[{ text: "tangent at the compression point", colour: ORANGE, dash: "6 4" }, { text: "height of the solids at the underflow concentration", colour: TEAL, dash: "3 3" }]}
      caption="Above: the cylinder at four times, each standing over its time on the curve below. The height of the solids is the measured one; the limits between the zones inside them are a sketch. Below: the readings of the first five hours and the construction of Talmage and Fitch; the test went on to 20 h.">
      <Panel w={W} h={H} label={`Batch settling test: cylinders at 0, 1, 1.75 and 5 hours above the curve of the height of the solids, with the tangent that meets the underflow line at ${g3(tu)} hours`}>
        <defs>{shown.map((_, i) => zone(i).map(([, a, b], j) => (
          <linearGradient key={`${i}${j}`} id={`sls-z${i}${j}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={ORANGE} stopOpacity={a} /><stop offset="1" stopColor={ORANGE} stopOpacity={b} /></linearGradient>
        )))}</defs>
        {shown.map((l, i) => {
          const cx = x.of(l.t / hour) + (i === 0 ? cw / 2 - 14 : 0), x0 = cx - cw / 2, h = l.H * px;
          let at = base - h;
          return (
            <g key={l.t} data-column={g3(l.t / hour)}>
              <rect x={x0} y={base - k.testH0_m * px} width={cw} height={k.testH0_m * px} fill={BLUE} fillOpacity={0.1} />
              {zone(i).map(([share], j) => { const y0 = at; at += share * h; return <rect key={j} x={x0} y={y0} width={cw} height={share * h} fill={`url(#sls-z${i}${j})`} />; })}
              <path d={`M${x0},${base - k.testH0_m * px - 8} L${x0},${base} L${x0 + cw},${base} L${x0 + cw},${base - k.testH0_m * px - 8}`} fill="none" stroke="currentColor" strokeWidth={1.6} />
              <line x1={x0} x2={x0 + cw} y1={base - h} y2={base - h} stroke="currentColor" />
              <text x={cx} y={base + 16} textAnchor="middle" {...TEXT}>{g3(l.t / hour)} h</text>
            </g>
          );
        })}
        <g>
          {([["clear liquid", BLUE, 0.14], ["initial concentration", ORANGE, 0.3], ["rising concentration", ORANGE, 0.55], ["compression", ORANGE, 0.85]] as const).map(([t, c, o], i) => (
            <g key={t}><rect x={194} y={36 + i * 20} width={13} height={13} fill={c} fillOpacity={o} stroke={INK} strokeWidth={0.6} /><text x={212} y={47 + i * 20} {...SMALL}>{t}</text></g>
          ))}
        </g>
        <Axes f={f} x={x} y={y} xLabel="time, h" yLabel="height of the boundary, m" />
        <path data-line="settling" d={path(settlingCurve(18000).map(([t, h]) => [x.of(t / hour), y.of(h)] as const))} fill="none" stroke={BLUE} strokeWidth={2.2} />
        {LAYERS.filter((l) => l.t <= 18000).map((l) => <circle key={l.t} cx={x.of(l.t / hour)} cy={y.of(l.H)} r={3.2} fill={BLUE} />)}
        <line data-line="underflow" x1={left} x2={right} y1={y.of(view.Hu)} y2={y.of(view.Hu)} stroke={TEAL} strokeWidth={1.6} strokeDasharray="3 3" />
        <text x={right} y={y.of(view.Hu) + (below ? 16 : -7)} textAnchor="end" fontSize={F} fill={TEAL}>{g3(view.Cu)} kg/m³</text>
        <path data-line="tangent" d={path([[left, y.of(Hi)], [x.of(tu), y.of(view.Hu)]])} fill="none" stroke={ORANGE} strokeWidth={1.8} strokeDasharray="6 4" />
        <circle cx={x.of(tc)} cy={y.of(k.compression_H_m)} r={5} fill="none" stroke={ORANGE} strokeWidth={2} />
        <text x={x.of(tc) + 10} y={y.of(k.compression_H_m) - 13} fontSize={F} fill={ORANGE}>compression point, {g3(tc)} h</text>
        <line x1={x.of(tu)} x2={x.of(tu)} y1={y.of(view.Hu)} y2={f.bottom} stroke={ORANGE} strokeWidth={1.4} />
        <text x={x.of(tu) + 6} y={f.bottom - 10} fontSize={F} fill={ORANGE}>time needed {g3(tu)} h</text>
      </Panel>
    </Figure>
  );
}

// ---- (c) the thickener -------------------------------------------------------------------------

export function ThickenerFigure(): JSX.Element {
  const k = THICK.kpis, l = 62, r = 330, c = 196, top = 74, wall = 142, deep = 184;
  const cone = (y: number): number => ((y - wall) / (deep - wall)) * (c - 12 - l);
  return (
    <Figure id="thickener"
      caption={`Section of the tank with the flows of the run; the depth is drawn larger than its proportion. The feed enters below the surface in a central well. The diameter is that of the area by Talmage and Fitch, ${whole(k.areaTalmageFitch_m2)} m².`}>
      <Panel w={410} h={300} label="Section of a thickener: clear zone at the top, settling zone, compression zone at the bottom; the overflow leaves over the rim and the underflow at the center of the bottom">
        <Heads id="sls-t" colours={{ k: "currentColor", b: BLUE, o: ORANGE }} />
        <rect x={l} y={top} width={r - l} height={28} fill={BLUE} fillOpacity={0.12} />
        <rect x={l} y={top + 28} width={r - l} height={wall - top - 28} fill={ORANGE} fillOpacity={0.25} />
        <path d={`M${l},${wall} L${r},${wall} L${r - cone(158)},158 L${l + cone(158)},158 z`} fill={ORANGE} fillOpacity={0.42} />
        <path d={`M${l + cone(158)},158 L${r - cone(158)},158 L${c + 12},${deep} L${c - 12},${deep} z`} fill={ORANGE} fillOpacity={0.85} />
        <path d={`M${l},${top - 4} L${l},${wall} L${c - 12},${deep} L${c - 12},206 M${c + 12},206 L${c + 12},${deep} L${r},${wall} L${r},${top - 4}`} fill="none" stroke="currentColor" strokeWidth={2} />
        {/* the channel around the rim */}
        <path d={`M${l},${top - 4} L${l},${top + 14} L${l - 18},${top + 14} L${l - 18},${top - 8} M${r},${top + 14} L${r + 18},${top + 14} L${r + 18},${top - 8}`} fill="none" stroke="currentColor" strokeWidth={1.6} />
        {/* the feed well and the rake */}
        <path d={`M${c - 24},52 L${c - 24},${top + 30} M${c + 24},52 L${c + 24},${top + 30}`} stroke="currentColor" strokeWidth={1.6} />
        <path d={`M${c},30 L${c},${deep - 10} M${l + 40},${wall + 6} L${c},${deep - 10} L${r - 40},${wall + 6}`} fill="none" stroke={INK} strokeWidth={1.6} />
        <path d={`M${c - 70},44 L${c - 12},44 L${c - 12},${top + 20}`} fill="none" stroke="currentColor" strokeWidth={1.8} markerEnd="url(#sls-t-k)" />
        <text x={8} y={22} {...BOLD}>feed</text>
        <text x={8} y={37} {...TEXT}>{g3(k.solidsMassFlow_kg_s)} kg/s solids</text><text x={8} y={52} {...TEXT}>{g3(k.liquidMassFlow_kg_s)} kg/s water</text>
        <path d={`M${r + 9},${top + 8} L${r + 9},${top + 44} L${r + 48},${top + 44}`} fill="none" stroke={BLUE} strokeWidth={1.8} markerEnd="url(#sls-t-b)" />
        <text x={r + 16} y={top + 61} {...BOLD}>overflow</text><text x={r + 16} y={top + 76} {...TEXT}>{g3(k.overflowLiquid_kg_s)} kg/s</text><text x={r + 16} y={top + 91} {...TEXT}>water</text>
        <path d={`M${c},${deep + 4} L${c},224 L${c + 56},224`} fill="none" stroke={ORANGE} strokeWidth={1.8} markerEnd="url(#sls-t-o)" />
        <text x={c + 64} y={216} {...BOLD}>underflow, {g3(k.underflowConcentration_kg_m3)} kg/m³</text>
        <text x={c + 64} y={231} {...TEXT}>{g3(k.solidsMassFlow_kg_s)} kg/s solids</text><text x={c + 64} y={246} {...TEXT}>{g3(k.underflowLiquid_kg_s)} kg/s water</text>
        <text x={l + 8} y={top + 19} {...TEXT}>clear liquid</text><text x={l + 8} y={top + 52} {...TEXT}>settling</text>
        <path d={`M50,200 L${l + 78},165`} stroke={INK} strokeWidth={1} /><text x={8} y={214} {...TEXT}>compression</text>
        <text x={c + 34} y={66} {...SMALL}>feed well</text>
        <path d={`M${l},260 L${l},276 M${r},260 L${r},276 M${l},268 L${r},268`} stroke={INK} fill="none" /><text x={c} y={288} textAnchor="middle" {...TEXT}>{g3(diameter(k.areaTalmageFitch_m2))} m</text>
      </Panel>
    </Figure>
  );
}

// ---- (d) the tubular bowl -----------------------------------------------------------------------

export function BowlFigure(): JSX.Element {
  const g = BOWL.geometry, k = BOWL.kpis, cx = 118, s = 4600, top = 62, bottom = 282;
  const X = (r: number): number => cx + r * s, Y = (z: number): number => bottom - z * (bottom - top);
  const line = (size: number): string => path(Array.from({ length: 21 }, (_, i) => [X(pathRadius(size, i / 20)), Y(i / 20)] as const));
  const small = 0.5, out = X(pathRadius(small, 1));
  const f: Frame = { left: 46, right: 346, top: 34, bottom: 262 };
  const x = logarithmic(0.1, 10, f.left, f.right), y = linear(0, 1, f.bottom, f.top);
  const c = BOWL.columns;
  return (
    <Figure id="bowl"
      legend={[{ text: "particle of the cut size", colour: ORANGE }, { text: "particle of half that size", colour: BLUE, dash: "6 4" }]}
      caption={`Left: the bowl with its liquid layer, the radius stretched about four times against the length. Both particles start at ${g3(middleRadius() * 1000)} mm, the radius that splits the layer into equal volumes. Right: the collected fraction of each size class of the run, with the cut size.`}>
      <Panel w={366} h={330} label="Section of a tubular bowl: a particle of the cut size reaches the wall as the liquid leaves, a particle of half the size leaves with the liquid">
        <Heads id="sls-b" colours={{ b: BLUE, o: ORANGE, k: "currentColor" }} />
        {[-1, 1].map((q) => <rect key={q} x={q < 0 ? X(-g.bowlRadius) : X(g.liquidRadius)} y={top} width={(g.bowlRadius - g.liquidRadius) * s} height={bottom - top} fill={BLUE} fillOpacity={0.12} />)}
        <path d={`M${X(-g.liquidRadius)},${top} L${X(-g.bowlRadius)},${top} L${X(-g.bowlRadius)},${bottom} L${cx - 9},${bottom} M${cx + 9},${bottom} L${X(g.bowlRadius)},${bottom} L${X(g.bowlRadius)},${top} L${X(g.liquidRadius)},${top}`} fill="none" stroke="currentColor" strokeWidth={3} />
        {[-1, 1].map((q) => <line key={q} x1={X(q * g.liquidRadius)} x2={X(q * g.liquidRadius)} y1={top} y2={bottom - 14} stroke={BLUE} strokeWidth={1} />)}
        <line x1={cx} x2={cx} y1={30} y2={bottom} stroke={INK} strokeDasharray="8 3 2 3" />
        <path d={`M${cx - 26},36 A26,8 0 1 0 ${cx + 22},33`} fill="none" stroke="currentColor" strokeWidth={1.4} markerEnd="url(#sls-b-k)" />
        <text x={cx + 34} y={30} {...TEXT}>{g4(g.speed)} rpm</text>
        <path d={`M${cx},320 L${cx},${bottom - 6}`} stroke="currentColor" strokeWidth={1.8} markerEnd="url(#sls-b-k)" />
        <text x={cx + 10} y={314} {...TEXT}>slurry in</text>
        <path d={`M${X(g.liquidRadius) - 5},${top + 8} L${X(g.liquidRadius) - 5},${top - 14} L${X(g.liquidRadius) + 46},${top - 14}`} fill="none" stroke={BLUE} strokeWidth={1.6} markerEnd="url(#sls-b-b)" />
        <text x={X(g.liquidRadius) + 52} y={top - 10} {...TEXT}>clarified liquid</text>
        <path data-line="cut" d={line(1)} fill="none" stroke={ORANGE} strokeWidth={2.4} markerEnd="url(#sls-b-o)" />
        <path data-line="small" d={line(small)} fill="none" stroke={BLUE} strokeWidth={2.2} strokeDasharray="6 4" markerEnd="url(#sls-b-b)" />
        <circle cx={X(middleRadius())} cy={bottom} r={4} fill="currentColor" />
        <text x={X(g.bowlRadius) + 10} y={top + 16} fontSize={F} fill={ORANGE}>{g3(k.cutSize_d50_um)} µm:</text><text x={X(g.bowlRadius) + 10} y={top + 31} fontSize={F} fill={ORANGE}>reaches the wall</text>
        <path d={`M${out + 4},${top + 24} L${X(g.bowlRadius) + 8},${top + 62}`} stroke={INK} strokeWidth={1} />
        <text x={X(g.bowlRadius) + 10} y={top + 68} fontSize={F} fill={BLUE}>{g3(k.cutSize_d50_um * small)} µm:</text><text x={X(g.bowlRadius) + 10} y={top + 83} fontSize={F} fill={BLUE}>leaves with the liquid</text>
        <text x={X(g.bowlRadius) + 10} y={top + 134} {...SMALL}>at the wall:</text><text x={X(g.bowlRadius) + 10} y={top + 149} {...SMALL}>{g3(k.gForce_wall)} times gravity</text>
        <text x={X(g.bowlRadius) + 10} y={top + 182} {...SMALL}>time in the bowl:</text><text x={X(g.bowlRadius) + 10} y={top + 197} {...SMALL}>{g3(k.residenceTime_s)} s</text>
      </Panel>
      <Panel w={360} h={330} label={`Collected fraction against particle size in the tubular bowl; half is collected at ${g3(k.cutSize_d50_um)} micrometers`}>
        <Axes f={f} x={x} y={y} xLabel="particle size, µm (logarithmic)" yLabel="fraction collected, %" yText={(v) => String(Math.round(v * 100))} />
        <path d={path(c.x_um.map((d, i) => [x.of(d), y.of(c.partition_actual[i]!)] as const))} fill="none" stroke={BLUE} strokeWidth={2.2} />
        {c.x_um.map((d, i) => <circle key={d} cx={x.of(d)} cy={y.of(c.partition_actual[i]!)} r={3.2} fill={BLUE} />)}
        <path d={path([[f.left, y.of(0.5)], [x.of(k.cutSize_d50_um), y.of(0.5)], [x.of(k.cutSize_d50_um), f.bottom]])} fill="none" stroke={ORANGE} strokeWidth={1.5} strokeDasharray="5 3" />
        <text x={f.left + 8} y={y.of(0.5) - 7} fontSize={F} fill={ORANGE}>cut size {g3(k.cutSize_d50_um)} µm</text>
      </Panel>
    </Figure>
  );
}

// ---- (e) the disc stack --------------------------------------------------------------------------

export function DiscStackFigure(): JSX.Element {
  const g = DISC.geometry, a = (g.discHalfAngle * Math.PI) / 180, s = 1080, cx = 160, r1 = g.innerRadius * s, r2 = g.outerRadius * s;
  const drop = (r2 - r1) / Math.tan(a), n = 7, y0 = 84, gap = 14, end = y0 + (n - 1) * gap + drop;
  // the enlarged space: along the disc (outward and down) and across it (outward and up)
  const u = [Math.sin(a), Math.cos(a)] as const, w = [Math.cos(a), -Math.sin(a)] as const, L = 232, B = 74, A = [34, 78] as const;
  const P = (along: number, across: number): Pt => [A[0] + along * u[0] + across * w[0], A[1] + along * u[1] + across * w[1]];
  const seg = (p: Pt, q: Pt): string => path([p, q]);
  const la = 90 - g.discHalfAngle;
  const along = (at: Pt, t: string, colour: string, extra = 0): JSX.Element =>
    <text x={at[0]} y={at[1]} transform={`rotate(${la} ${at[0]} ${at[1]})`} dy={extra} fontSize={F} fill={colour} textAnchor="middle">{t}</text>;
  return (
    <Figure id="disc-stack"
      caption={`Left: section of the stack, with ${n} of its ${g3(g.discSpaces)} spaces drawn and their gap enlarged. Right: one space. A particle settles only across the gap, to the underside of the upper disc, and slides outward along it.`}>
      <Panel w={330} h={316} label="Section of a disc stack: the slurry comes down the center and enters the spaces between conical discs from outside; the liquid leaves near the axis and the solids collect at the outer wall">
        <Heads id="sls-d" colours={{ b: BLUE, o: ORANGE, k: "currentColor" }} />
        <path d={`M${cx - 30},50 L${cx - r1 - 6},58 L${cx - r2 - 14},${y0 + drop - 10} L${cx - r2 - 38},${y0 + drop + 34} L${cx - r2 - 14},${end + 26} L${cx + r2 + 14},${end + 26} L${cx + r2 + 38},${y0 + drop + 34} L${cx + r2 + 14},${y0 + drop - 10} L${cx + r1 + 6},58 L${cx + 30},50`} fill={BLUE} fillOpacity={0.1} stroke="currentColor" strokeWidth={2.4} />
        {[-1, 1].map((q) => <path key={q} d={`M${cx + q * (r2 + 14)},${y0 + drop + 4} L${cx + q * (r2 + 36)},${y0 + drop + 34} L${cx + q * (r2 + 14)},${end + 18} z`} fill={ORANGE} fillOpacity={0.7} />)}
        {Array.from({ length: n + 1 }, (_, i) => [-1, 1].map((q) => (
          <line key={`${i}${q}`} x1={cx + q * r1} y1={y0 + (i - 0.5) * gap} x2={cx + q * r2} y2={y0 + (i - 0.5) * gap + drop} stroke="currentColor" strokeWidth={1.3} />
        )))}
        <line x1={cx} x2={cx} y1={14} y2={end + 26} stroke={INK} strokeDasharray="8 3 2 3" />
        <path d={`M${cx},18 L${cx},${end + 14} L${cx + r2 - 6},${end + 14}`} fill="none" stroke="currentColor" strokeWidth={1.8} markerEnd="url(#sls-d-k)" />
        <path d={`M${cx - r1 + 10},${y0 + 40} L${cx - r1 + 10},62 L${cx - 23},34 L${cx - 66},34`} fill="none" stroke={BLUE} strokeWidth={1.8} markerEnd="url(#sls-d-b)" />
        <text x={cx + 8} y={24} {...TEXT}>slurry in</text><text x={8} y={24} {...TEXT}>clarified liquid</text>
        <text x={cx + r2 + 40} y={end + 44} textAnchor="end" fontSize={F} fill={ORANGE}>solids at the wall</text>
        <text x={8} y={end + 44} {...SMALL}>{g4(g.speed)} rpm, radius {g3(g.outerRadius * 100)} cm</text>
      </Panel>
      <Panel w={330} h={316} label="One space between two discs: the liquid flows inward along the space, a particle crosses the gap to the upper disc and slides outward">
        <Heads id="sls-e" colours={{ b: BLUE, o: ORANGE, k: "currentColor" }} />
        <path d={`${seg(P(0, 0), P(L, 0))} L${P(L, B).map((v) => v.toFixed(1)).join(",")} L${P(0, B).map((v) => v.toFixed(1)).join(",")} z`} fill={BLUE} fillOpacity={0.1} />
        <path d={seg(P(0, 0), P(L, 0))} stroke="currentColor" strokeWidth={3} /><path d={seg(P(0, B), P(L, B))} stroke="currentColor" strokeWidth={3} />
        {[0.24, 0.5].map((q) => <path key={q} d={seg(P(L * 0.98, B * q), P(L * 0.7, B * q))} stroke={BLUE} strokeWidth={1.6} markerEnd="url(#sls-e-b)" />)}
        <path data-line="particle" d={seg(P(L * 0.9, 4), P(L * 0.24, B - 6))} stroke={ORANGE} strokeWidth={2.4} markerEnd="url(#sls-e-o)" />
        <circle cx={P(L * 0.9, 4)[0]} cy={P(L * 0.9, 4)[1]} r={4.5} fill={ORANGE} />
        <path d={seg(P(L * 0.3, B - 8), P(L * 0.86, B - 8))} stroke={ORANGE} strokeWidth={1.6} strokeDasharray="3 3" markerEnd="url(#sls-e-o)" />
        {along(P(L * 0.46, B + 9), "upper disc", "currentColor")}{along(P(L * 0.42, -8), "lower disc", "currentColor", 9)}
        <path d={seg(P(10, 3), P(10, B - 3))} stroke="currentColor" strokeWidth={1.4} markerEnd="url(#sls-e-k)" />
        <text x={P(4, B)[0] - 2} y={P(4, B)[1] - 14} textAnchor="middle" {...TEXT}>settling distance</text>
        <text x={P(L, B / 2)[0] - 6} y={P(L, 0)[1] + 28} textAnchor="middle" fontSize={F} fill={BLUE}>slurry enters here</text>
        <text x={P(L * 0.5, B)[0] + 32} y={P(L * 0.5, B)[1] - 22} {...SMALL}>solids slide</text><text x={P(L * 0.5, B)[0] + 32} y={P(L * 0.5, B)[1] - 7} {...SMALL}>outward</text>
      </Panel>
    </Figure>
  );
}

// ---- (f) the hydrocyclone --------------------------------------------------------------------------

export function HydrocycloneFigure(): JSX.Element {
  const k = CYCLONE.kpis, c = CYCLONE.columns, cx = 142, R = 52, y0 = 66, y1 = 138, y2 = 288, tip = 11;
  const half = (y: number): number => (y <= y1 ? R : R - ((y - y1) / (y2 - y1)) * (R - tip));
  const spiral = (from: number, to: number, turns: number, width: (y: number) => number): string =>
    path(Array.from({ length: 160 }, (_, i) => { const q = i / 159, y = from + q * (to - from); return [cx + width(y) * Math.sin(q * turns * 2 * Math.PI - Math.PI / 2), y] as const; }));
  const f: Frame = { left: 46, right: 346, top: 34, bottom: 292 };
  const x = logarithmic(50, 2000, f.left, f.right), y = linear(0, 1, f.bottom, f.top);
  const line = (v: readonly number[]): string => path(c.x_um.map((d, i) => [x.of(d), y.of(v[i]!)] as const));
  const flow = (at: number, yy: number, name: string, kg: number, share: string): JSX.Element => (
    <g><text x={at} y={yy} {...BOLD}>{name}</text><text x={at} y={yy + 15} {...TEXT}>{g3(tph(kg))} t/h solids</text><text x={at} y={yy + 30} {...SMALL}>{share}</text></g>
  );
  return (
    <Figure id="hydrocyclone"
      legend={[{ text: "model, with the water split", colour: BLUE }, { text: "corrected curve", colour: ORANGE, dash: "6 4" }, { text: "measured in the test", colour: "currentColor", dot: true }]}
      caption="Left: the slurry enters along the wall and spirals down; the inner part turns back and leaves at the top. Right: the partition curve of the test. The curve was made from the same measurements; the finest class is the one where the measured point and the model part.">
      <Panel w={330} h={344} label="Section of a hydrocyclone: an outer spiral carries the coarse particles down to the underflow, an inner spiral carries the fines up to the overflow">
        <Heads id="sls-h" colours={{ b: BLUE, o: ORANGE, k: "currentColor" }} />
        <path d={`M${cx - R},${y0} L${cx - R},${y1} L${cx - tip},${y2} M${cx + tip},${y2} L${cx + R},${y1} L${cx + R},${y0} M${cx - R},${y0} L${cx - 17},${y0} M${cx + 17},${y0} L${cx + R},${y0}`} fill="none" stroke="currentColor" strokeWidth={2.4} />
        <path d={`M${cx - 17},34 L${cx - 17},${y0 + 52} M${cx + 17},34 L${cx + 17},${y0 + 52}`} stroke="currentColor" strokeWidth={2} />
        <path data-line="outer" d={spiral(y0 + 14, y2 + 8, 7, (yy) => half(Math.min(yy, y2)) - 5)} fill="none" stroke={ORANGE} strokeWidth={1.6} markerEnd="url(#sls-h-o)" />
        <path data-line="inner" d={spiral(y2 - 50, 30, 8, () => 8)} fill="none" stroke={BLUE} strokeWidth={1.8} />
        <path d={`M${cx},34 L${cx},14 L${cx + 44},14`} fill="none" stroke={BLUE} strokeWidth={1.8} markerEnd="url(#sls-h-b)" />
        <path d={`M20,${y0 + 14} L${cx - R - 2},${y0 + 14}`} stroke="currentColor" strokeWidth={1.8} markerEnd="url(#sls-h-k)" />
        <path d={`M${cx},${y2 + 10} L${cx},330 L${cx + 44},330`} fill="none" stroke={ORANGE} strokeWidth={1.8} markerEnd="url(#sls-h-o)" />
        <text x={8} y={y0 + 34} {...BOLD}>feed</text><text x={8} y={y0 + 49} {...TEXT}>{g3(tph(k.solidsMassFlow_kg_s))} t/h</text><text x={8} y={y0 + 64} {...TEXT}>of solids</text>
        {flow(cx + 52, 16, "overflow", k.overflow_solids_kg_s, `${pct(1 - k.fluidTo_underflow)} % of the water`)}
        {flow(cx + 52, 304, "underflow", k.underflow_solids_kg_s, `${pct(k.fluidTo_underflow)} % of the water`)}
        <text x={cx + R + 12} y={y1 + 34} fontSize={F} fill={ORANGE}>outer spiral,</text><text x={cx + R + 12} y={y1 + 49} fontSize={F} fill={ORANGE}>downward</text>
        <text x={cx + R + 12} y={y1 + 84} fontSize={F} fill={BLUE}>inner spiral,</text><text x={cx + R + 12} y={y1 + 99} fontSize={F} fill={BLUE}>upward</text>
      </Panel>
      <Panel w={360} h={344} label={`Partition curve of the hydrocyclone: half of the class of ${g3(k.d50_um)} micrometers leaves in the underflow, and the curve levels off at the water split of ${pct(k.bypass)} percent`}>
        <Axes f={f} x={x} y={y} xLabel="particle size, µm (logarithmic)" yLabel="fraction to the underflow, %" yText={(v) => String(Math.round(v * 100))} />
        <path data-line="corrected" d={line(c.partition_corrected)} fill="none" stroke={ORANGE} strokeWidth={1.8} strokeDasharray="6 4" />
        <path data-line="actual" d={line(c.partition_actual)} fill="none" stroke={BLUE} strokeWidth={2.2} />
        {MEASURED.map((m) => <circle key={m.x} data-measured="" cx={x.of(m.x)} cy={y.of(m.y)} r={4.5} fill="none" stroke="currentColor" strokeWidth={1.7} />)}
        <path d={path([[x.of(k.d50_um), y.of(0.5)], [x.of(k.d50_um), f.bottom]])} stroke={TEAL} strokeWidth={1.5} strokeDasharray="5 3" />
        <text x={x.of(k.d50_um) + 7} y={f.bottom - 10} fontSize={F} fill={TEAL}>cut size {g3(k.d50_um)} µm</text>
        <text x={f.left + 8} y={y.of(k.bypass) + 26} fontSize={F} fill={BLUE}>water, {pct(k.bypass)} %</text>
      </Panel>
    </Figure>
  );
}

// ---- (g) the machines side by side ------------------------------------------------------------------

export function MachinesFigure(): JSX.Element {
  const f: Frame = { left: 50, right: 378, top: 34, bottom: 324 };
  const x = logarithmic(0.01, 1000, f.left, f.right), y = logarithmic(0.01, 1000, f.bottom, f.top);
  const runs = (r: readonly { feed_m3_s: number; cutSize_d50_um: number }[]): Pt[] => r.map((q) => [x.of(m3h(q.feed_m3_s)), y.of(q.cutSize_d50_um)] as const);
  const bowl = runs(FLOWS.tubularBowl), disc = runs(FLOWS.discStack);
  const tank = [1, 1000].map((q) => [x.of(q), y.of(cutAt(TANK, q / 3600))] as const), lim = stokesLimit();
  const hc: Pt = [x.of(cycloneFlow()), y.of(CYCLONE.kpis.d50_um)];
  return (
    <Figure id="machines"
      caption={`Calcite in water at 25 °C. The dots of the two centrifuges are runs of the engine; the line of the ${TANK} m² tank follows from the same law with its own area. The hydrocyclone is the quartz test of the preceding section, a denser slurry, shown for its scale.`}>
      <Panel w={400} h={368} label="Cut size against flow on logarithmic axes: a small tubular bowl, a disc stack, a gravity tank of 100 square meters, and the hydrocyclone test as one point">
        <Axes f={f} x={x} y={{ ...y, minor: [] }} xLabel="flow of slurry, m³/h (logarithmic)" yLabel="cut size, µm (logarithmic)" />
        <line x1={f.left} x2={f.right} y1={y.of(lim)} y2={y.of(lim)} stroke={INK} strokeDasharray="6 4" />
        <text x={f.left + 8} y={y.of(lim) + 16} {...SMALL}>Reynolds number above 1 under gravity from {g3(lim)} µm</text>
        <path d={path(tank)} stroke={TEAL} strokeWidth={2.2} fill="none" /><path d={path(disc)} stroke={BLUE} strokeWidth={2.2} fill="none" /><path d={path(bowl)} stroke={ORANGE} strokeWidth={2.2} fill="none" />
        {disc.map((p) => <circle key={p[0]} cx={p[0]} cy={p[1]} r={3.5} fill={BLUE} />)}{bowl.map((p) => <circle key={p[0]} cx={p[0]} cy={p[1]} r={3.5} fill={ORANGE} />)}
        <path d={`M${hc[0]},${hc[1] - 6} l6,10 l-12,0 z`} fill="currentColor" /><text x={hc[0] - 12} y={hc[1] - 2} textAnchor="end" {...TEXT}>hydrocyclone test, {g3(CYCLONE.kpis.d50_um)} µm</text>
        <text x={tank[0]![0] - 6} y={tank[0]![1] - 6} textAnchor="end" fontSize={F} fill={TEAL}>gravity tank, {TANK} m²</text>
        <text x={disc[2]![0] + 8} y={disc[2]![1] + 5} fontSize={F} fill={BLUE}>disc stack</text>
        <text x={bowl[0]![0] + 26} y={bowl[0]![1] + 8} fontSize={F} fill={ORANGE}>tubular bowl, {g3(BOWL.kpis.bowlVolume_m3 * 1000)} L</text>
      </Panel>
    </Figure>
  );
}

