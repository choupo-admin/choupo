/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/
/*---------------------------------------------------------------------------*\
  GasEmissionsFigures -- the ten figures of the chapter `gas-emissions`
  (BACKLOG C206), plain SVG on the shared marks.  Every length that stands for a
  quantity and every printed number comes from gasEmissionsFacts.ts; the trains
  of section 9 are sketches.  On a narrow page the plots are drawn 300 units wide
  instead of 430, so that their letters stay above 12 px; `narrow` forces it.
\*---------------------------------------------------------------------------*/

import {
  AMMONIA_GAS, BURN, CLOCK, FLASH, FREEZE, HOLD, LEAN, LEFT, BOTH, LEVELS, MOLAR, NOX_IN, NOX_PPM, PRESSURES, PURGE, QUARTER_G, SLIP_PPM, VESSELS, V_REF, WASH, bought, burn, coldLine, corrected, f, k, left, mustDestroy, selfSustaining, vessel, wash, type Vessel,
} from "./gasEmissionsFacts.js";
import { Axes, Band, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";
import { useNarrowViewport } from "./methodsChrome.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * Math.log(v / d0) / Math.log(d1 / d0);
/** Is the page narrow?  `force` answers for the tests. */
const useNarrow = (force?: boolean): boolean => { const seen = useNarrowViewport(); return force ?? seen; };
const W = (narrow: boolean): number => (narrow ? 300 : 430);
interface Drawn { narrow?: boolean }
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
/** Grid and labels of a logarithmic ordinate; ticks are given with their names. */
const LogY = ({ Y, ticks, x0, x1 }: { Y: (v: number) => number; ticks: readonly (readonly [number, string])[]; x0: number; x1: number }): JSX.Element => (
  <g>{ticks.map(([v, n]) => <g key={n}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.22} /><T x={x0 - 5} y={Y(v) + 4} anchor="end">{n}</T></g>)}</g>
);
const Dots = ({ p, color, data }: { p: readonly Pt[]; color: string; data?: string }): JSX.Element => <g data-dots={data}>{p.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={3.8} fill={color} stroke={PAPER} />)}</g>;
const Ring = ({ x, y }: { x: number; y: number }): JSX.Element => <circle cx={x} cy={y} r={7} fill="none" stroke={INK} strokeWidth={2} />;

// ---- 1. three gases -----------------------------------------------------------------------------------------

export interface Share { name: string; part: number; color: string }
const share = (kmol: Record<string, number>, mw: Record<string, number>, name: string): number => kmol[name]! * mw[name]!;
export const GASES: readonly { id: string; name: string; kg: number; first: string; parts: readonly Share[] }[] = [
  { id: "ammonia", name: "ammonia plant, flash gas", kg: AMMONIA_GAS.kg, first: "recover: compress it back", parts: [
    { name: "ammonia", part: AMMONIA_GAS.nh3 / AMMONIA_GAS.kg, color: COLD }, { name: "other", part: 1 - AMMONIA_GAS.nh3 / AMMONIA_GAS.kg, color: DIM }] },
  { id: "acetone", name: "acetone plant, gas of the flash drum", kg: FLASH.kg, first: "recover: condense it", parts: (() => {
    const a = share(FLASH.kmol, FLASH.mw, "acetone") / FLASH.kg, h = share(FLASH.kmol, FLASH.mw, "H2") / FLASH.kg; return [{ name: "acetone", part: a, color: FLOW }, { name: "hydrogen", part: h, color: HEAT }, { name: "other", part: 1 - a - h, color: DIM }]; })() },
  { id: "benzene", name: "benzene plant, purge", kg: PURGE.kg, first: "use as fuel: burn it", parts: (() => {
    const m = share(PURGE.kmol, PURGE.mw, "CH4") / PURGE.kg, b = share(PURGE.kmol, PURGE.mw, "benzene") / PURGE.kg; return [{ name: "methane", part: m, color: HEAT }, { name: "benzene", part: b, color: LOSS }, { name: "other", part: 1 - m - b, color: DIM }]; })() },
];

export function GasesFigure({ narrow }: Drawn): JSX.Element {
  const n = useNarrow(narrow), R = W(n) - (n ? 4 : 12), x0 = n ? 4 : 12, X = scale(0, 1, x0, R), h = n ? 80 : 66, low = n ? 68 : 54;
  return (
    <Frame id="gases" caption="One kilogram of each of three gases that leave tutorial plants, split by mass, with the first step that suits it.  Orange: what burns.  Blue and green: what can be recovered.  Red: the benzene.  Gray: everything else.">
      <svg viewBox={`0 0 ${W(n)} ${3 * h + 6}`} style={wide(640)} role="img" aria-label="Composition by mass of three outgoing gases, with the first step for each">
        {GASES.map((q, i) => { let x = 0; return (
          <g key={q.id} data-gas={q.id}>
            <L x={x0} y={i * h + 14} bold>{q.name}</L><L x={R} y={i * h + 14} anchor="end">{k(q.kg, 4)} kg/h</L>
            {q.parts.map((p) => { const at = x; x += p.part; return (
              <g key={p.name} data-part={p.part}><rect x={X(at)} y={i * h + 20} width={X(p.part) - x0} height={20} fill={p.color} opacity={p.name === "other" ? 0.35 : 1} />
                {p.part > 0.2 && <T x={(X(at) + X(at + p.part)) / 2} y={i * h + 34} fill={PAPER} bold>{p.name} {f(100 * p.part, 0)} %</T>}</g>); })}
            <L x={x0} y={i * h + low}>{q.first}</L>
            {q.id !== "ammonia" && (() => { const at = q.parts[0]!.part, p = q.parts[1]!; return <L x={R} y={i * h + 54} anchor="end" fill={p.color}>{p.name} {f(100 * p.part, 0)} %, from {f(100 * at, 0)} to {f(100 * (at + p.part), 0)}</L>; })()}
          </g>); })}
      </svg>
    </Frame>
  );
}

// ---- 2. the reference oxygen ----------------------------------------------------------------------------------

export function OxygenFigure({ ratio, narrow }: { ratio: number } & Drawn): JSX.Element {
  const n = useNarrow(narrow), R = W(n) - 16, X = scale(1, 4.1, 46, R), Y = scale(0, 0.5, 236, 28), at = left(ratio), raw = LEFT.map((r): Pt => [X(r.ratio), Y(r.mg)]), flat = LEFT.map((r): Pt => [X(r.ratio), Y(corrected(r.mg, r.o2))]);
  return (
    <Frame id="oxygen" caption={`Benzene in the dry stack gas of the burned purge, against the air ratio.  In all the runs 99.99 % of the benzene is destroyed BY DECLARATION, which leaves ${f(1000 * at.benzene, 0)} g/h.  Lower line: as measured.  Upper line: the same runs corrected to 3 % of oxygen with the formula of this section.  The ring marks the air chosen above.`}>
      <svg viewBox={`0 0 ${W(n)} 280`} style={wide(620)} role="img" aria-label="Benzene concentration against air ratio, as measured and corrected to three percent oxygen, for a declared destruction of 99.99 percent">
        <Axes x0={46} x1={R} y0={236} y1={28} X={X} Y={Y} xt={n ? [1, 2, 3, 4] : [1, 1.5, 2, 2.5, 3, 3.5, 4]} yt={[0, 0.1, 0.2, 0.3, 0.4, 0.5]} xname="air ratio" yname={`${n ? "" : "benzene, "}mg/Nm³ dry (99.99 % destroyed, declared)`} />
        <path d={line(flat)} fill="none" stroke={FLOW} strokeWidth={2.4} /><path d={line(raw)} fill="none" stroke={HEAT} strokeWidth={2.4} />
        <Dots p={flat} color={FLOW} data="corrected" /><Dots p={raw} color={HEAT} data="measured" /><Ring x={X(ratio)} y={Y(at.mg)} />
        <L x={X(4)} y={Y(corrected(LEFT[0]!.mg, LEFT[0]!.o2)) - 9} anchor="end" fill={FLOW}>at 3 % oxygen: {f(corrected(at.mg, at.o2), 3)}</L>
        <L x={X(2.55)} y={Y(n ? 0.235 : 0.225)} fill={HEAT}>as measured</L><L x={X(1.05)} y={Y(0.05)}>{f(1000 * at.benzene, 2)} g/h in every run</L>
      </svg>
    </Frame>
  );
}

// ---- 3. one mass of benzene in three volumes ---------------------------------------------------------------------------

/** The same grams of benzene over the wet gas, the dry gas and the gas at 3 % of oxygen; each bar is a volume. */
export function StackFigure({ ratio, narrow }: { ratio: number } & Drawn): JSX.Element {
  const n = useNarrow(narrow), x0 = 4, R = W(n) - 4, h = 82, r = left(ratio), X = scale(0, left(4).wet, x0, R), grams = 1000 * r.benzene;
  const rows = [
    { id: "wet", name: "1. The gas as it leaves", gas: r.wet, says: "99.99 % destroyed, declared; no level is read here", color: INK },
    { id: "dry", name: "2. The water taken out", gas: r.dry, says: `for an oxidizer: destroy ${f(100 * mustDestroy(r.dry), 3)} %`, color: HEAT },
    { id: "reference", name: "3. The extra air taken out, to 3 % O₂", gas: V_REF, says: `for a furnace: destroy ${f(100 * mustDestroy(V_REF), 3)} %`, color: FLOW },
  ] as const;
  return (
    <Frame id="stack" caption={`The burned purge at ${ratio} times the air it needs.  The length of each bar is a flow of gas in normal cubic meters per hour.  The red square is the benzene, the same in the three bars: ${f(grams, 2)} g/h, with 99.99 % destroyed BY DECLARATION.  Written under each bar: the grams divided by that gas, and the destruction that the level of ${LEVELS.benzene[1]} mg/Nm³ asks for.`}>
      <svg viewBox={`0 0 ${W(n)} ${3 * h}`} style={wide(620)} role="img" aria-label="The same mass of benzene in the wet gas, in the dry gas and in the gas corrected to three percent oxygen">
        {rows.map((q, i) => { const y = i * h, parts = [[0, V_REF, FLOW], [V_REF, r.dry, COLD], [r.dry, r.wet, WORK]] as const; return (
          <g key={q.id} data-stage={q.id} data-gas={q.gas}>
            <L x={x0} y={y + 14} bold>{q.name}</L>
            {parts.slice(0, 3 - i).map(([a, b, c]) => <rect key={c} x={X(a)} y={y + 20} width={X(b) - X(a)} height={20} fill={c} opacity={0.55} />)}
            <rect x={x0 + 5} y={y + 25} width={10} height={10} fill={LOSS} stroke={PAPER} />
            <L x={x0} y={y + 54}>{f(grams, 2)} g/h in {k(q.gas * MOLAR, 4)} Nm³/h: {f(1e6 * r.benzene / (q.gas * MOLAR), 3)} mg/Nm³</L>
            <L x={x0} y={y + 69} fill={q.color} bold={i > 0}>{q.says}</L>
          </g>); })}
      </svg>
      <Key items={[{ color: LOSS, name: "benzene" }, { color: FLOW, name: "gas at 3 % of oxygen" }, { color: COLD, name: "extra air" }, { color: WORK, name: "water vapor" }]} />
    </Frame>
  );
}

// ---- 4. temperature and gas flow of the flame --------------------------------------------------------------------

export function FlameFigure({ ratio }: { ratio: number }): JSX.Element {
  const X = scale(1.9, 4.1, 46, 286), Y1 = scale(800, 1600, 226, 28), Y2 = scale(0, 100, 226, 28), at = burn(Math.max(2, ratio)), t = BURN.map((r): Pt => [X(r.ratio), Y1(r.t)]), v = BURN.map((r): Pt => [X(r.ratio), Y2(r.dry * 22.414 / 1000)]);
  return (
    <Frame id="flame" caption="The purge burned with air, both at 25 °C, brought to equilibrium without loss of heat.  First plot: temperature of the gas.  Second plot: dry gas to be moved and measured.  The runs start at twice the air needed, because hotter flames leave the range of the heat capacities.  The ring marks the air chosen above.">
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Flame temperature against air ratio">
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y1} xt={[2, 2.5, 3, 3.5, 4]} yt={[800, 1000, 1200, 1400, 1600]} xname="air ratio" yname="temperature, K" />
          <path d={line(t)} fill="none" stroke={HEAT} strokeWidth={2.4} /><Dots p={t} color={HEAT} data="flame" /><Ring x={X(at.ratio)} y={Y1(at.t)} />
          <L x={X(at.ratio) + (at.ratio > 3 ? -12 : 11)} y={Y1(at.t) + (at.ratio > 3 ? 20 : -8)} anchor={at.ratio > 3 ? "end" : "start"}>{k(at.t, 4)} K</L>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Dry stack gas against air ratio">
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y2} xt={[2, 2.5, 3, 3.5, 4]} yt={[0, 20, 40, 60, 80, 100]} xname="air ratio" yname="dry gas, thousand Nm³/h" />
          <path d={line(v)} fill="none" stroke={COLD} strokeWidth={2.4} /><Dots p={v} color={COLD} data="volume" /><Ring x={X(at.ratio)} y={Y2(at.dry * 22.414 / 1000)} />
          <L x={X(at.ratio) + (at.ratio > 3 ? -10 : 10)} y={Y2(at.dry * 22.414 / 1000) + (at.ratio > 3 ? -12 : 20)} anchor={at.ratio > 3 ? "end" : "start"}>{f(at.dry * 22.414 / 1000, 1)}</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 5. a lean vent -------------------------------------------------------------------------------------------------

const RETURNS = [[0, HEAT], [0.7, WORK], [0.95, FLOW]] as const;
export function LeanFigure({ narrow }: Drawn): JSX.Element {
  const n = useNarrow(narrow), R = W(n) - 16, X = scale(0, 45, 46, R), Y = scale(0, 7000, 246, 28), dx = [5, 7, 7], dy = [-9, -9, -13], a = ["start", "start", "start"] as const;
  return (
    <Frame id="lean" caption={`Heat to be bought to hold ${k(22414, 5)} Nm³/h of air with acetone at ${k(HOLD, 4)} K, against the strength of the vent.  Dots: runs.  Upper line: the straight line through them.  The two lower lines are page arithmetic with 70 and 95 % of the heat returned by an exchanger.  To the right of the dashed line the vent is stronger than a quarter of its lower explosive limit.`}>
      <svg viewBox={`0 0 ${W(n)} 290`} style={wide(620)} role="img" aria-label="Heat to be bought against the acetone in the vent, for three amounts of returned heat">
        <rect x={X(QUARTER_G)} y={28} width={R - X(QUARTER_G)} height={218} fill={LOSS} opacity={0.12} />
        <Axes x0={46} x1={R} y0={246} y1={28} X={X} Y={Y} xt={[0, 10, 20, 30, 40]} yt={[0, 1000, 2000, 3000, 4000, 5000, 6000, 7000]} xname="acetone in the vent, g/Nm³" yname="heat to be bought, kW" />
        <line x1={X(QUARTER_G)} x2={X(QUARTER_G)} y1={246} y2={28} stroke={LOSS} strokeWidth={1.8} strokeDasharray="5 4" /><L x={X(QUARTER_G) + 7} y={46} fill={LOSS}>above a quarter of the</L><L x={X(QUARTER_G) + 7} y={60} fill={LOSS}>explosive limit</L>
        {RETURNS.map(([r, c], i) => { const end = selfSustaining(r); return (
          <g key={r} data-zero={end}><line x1={X(0)} y1={Y(bought(0, r))} x2={X(end)} y2={Y(0)} stroke={c} strokeWidth={2.4} /><circle cx={X(end)} cy={Y(0)} r={4.4} fill={c} stroke={PAPER} /><L x={X(end) + dx[i]!} y={Y(0) + dy[i]!} anchor={a[i]} fill={c} bold>{f(end, 1)}</L></g>); })}
        <Dots p={LEAN.map((r): Pt => [X(r.g), Y(r.kW)])} color={HEAT} data="lean" />
      </svg>
      <Key items={[{ color: HEAT, name: "no heat returned" }, { color: WORK, name: "70 % returned" }, { color: FLOW, name: "95 % returned" }]} />
    </Frame>
  );
}

// ---- 6. ceiling and clock ----------------------------------------------------------------------------------------------

export function ClockFigure({ narrow }: Drawn): JSX.Element {
  const n = useNarrow(narrow), R = W(n) - 16, X = scale(1280, 2150, 46, R), Y = logScale(1e-5, 1e4, 246, 28), sets = [["top", INK], ["s10", WORK], ["s1", HEAT]] as const;
  return (
    <Frame id="clock" caption="Nitrogen oxide in lean burned gas of hydrogen and air, at 1 atm, in parts per million of the wet gas.  The axis is logarithmic: each mark is a factor of a hundred.  Upper line: chemical equilibrium, the ceiling for a gas held at that temperature.  Lower lines: what the heat alone makes in 10 s and in 1 s, starting with none.  Neither line is the emission of a burner, whose flame front is hotter than the gas behind it.">
      <svg viewBox={`0 0 ${W(n)} 290`} style={wide(620)} role="img" aria-label="Nitrogen oxide at equilibrium, after ten seconds and after one second, against temperature">
        <LogY Y={Y} x0={46} x1={R} ticks={[[1e-4, "0.0001"], [1e-2, "0.01"], [1, "1"], [100, "100"], [1e4, "10 000"]]} />
        <Axes x0={46} x1={R} y0={246} y1={28} X={X} Y={Y} xt={[1300, 1500, 1700, 1900, 2100]} yt={[]} xname="temperature, K" yname="nitrogen oxide, ppm" />
        {sets.map(([s, c]) => { const p = CLOCK.map((r): Pt => [X(r.t), Y(r[s])]); return <g key={s}><path d={line(p)} fill="none" stroke={c} strokeWidth={2.2} /><Dots p={p} color={c} data={s} /></g>; })}
        <L x={X(1310)} y={Y(CLOCK[0]!.top) + 20}>the ceiling: equilibrium</L><L x={X(n ? 1480 : 1500)} y={Y(CLOCK[2]!.s10) - 14} anchor="end" fill={WORK}>after 10 s</L><L x={X(1520)} y={Y(CLOCK[2]!.s1) + 16} fill={HEAT}>after 1 s</L>
      </svg>
    </Frame>
  );
}

// ---- 7. the window of ammonia -----------------------------------------------------------------------------------------------

export function WindowFigure({ t, narrow }: { t: number } & Drawn): JSX.Element {
  const n = useNarrow(narrow), R = W(n) - 16, X = scale(1090, 1510, 46, R), Y = scale(0, 500, 246, 28), v = vessel(t), of = (key: "nox" | "nh3" | "n2o"): Pt[] => VESSELS.map((r: Vessel): Pt => [X(r.t), Y(r[key])]);
  const lines = [["nox", HEAT], ["nh3", COLD], ["n2o", WORK]] as const;
  return (
    <Frame id="window" caption={`What is left after a tenth of a second in vessels at one temperature each: ${f(NOX_IN, 0)} ppm of nitrogen oxide and 450 of ammonia at the start.  The shaded band is the window that the decision gives, up to 1273 K.  Dashed lines: the limits of the decision, each in the color of its gas, ${LEVELS.noxOxidizer[1]} mg/Nm³ or ${f(NOX_PPM, 0)} ppm of oxides and ${LEVELS.slip[1]} mg/Nm³ or ${f(SLIP_PPM, 0)} ppm of ammonia.  Narrow strip: from the first to the last vessel that meets both, ${BOTH[0]!.t} and ${BOTH[BOTH.length - 1]!.t} K.  The straight pieces guide the eye.  Rings: the vessel chosen above.`}>
      <svg viewBox={`0 0 ${W(n)} 290`} style={wide(620)} role="img" aria-label="Nitrogen oxides, ammonia and nitrous oxide left against temperature">
        <rect x={46} y={28} width={X(1273) - 46} height={218} fill={FLOW} opacity={0.12} />
        <Axes x0={46} x1={R} y0={246} y1={28} X={X} Y={Y} xt={[1100, 1200, 1300, 1400, 1500]} yt={[0, 100, 200, 300, 400, 500]} xname="temperature, K" yname="left in the gas, ppm" />
        {([[NOX_PPM, HEAT], [SLIP_PPM, COLD]] as const).map(([v0, c]) => <line key={c} data-limit={v0} x1={46} x2={R} y1={Y(v0)} y2={Y(v0)} stroke={c} strokeWidth={1.8} strokeDasharray="6 4" />)}
        <rect data-both={BOTH.map((r) => r.t).join(" ")} x={X(BOTH[0]!.t)} y={Y(320)} width={X(BOTH[BOTH.length - 1]!.t) - X(BOTH[0]!.t)} height={246 - Y(320)} fill={FLOW} opacity={0.5} /><L x={X(1306)} y={Y(320) + 9} fill={FLOW}>both limits met</L>
        {lines.map(([s, c]) => <g key={s}><path d={line(of(s))} fill="none" stroke={c} strokeWidth={s === "n2o" ? 1.6 : 2.4} /><Dots p={of(s)} color={c} data={s} /></g>)}
        <Ring x={X(t)} y={Y(v.nox)} /><Ring x={X(t)} y={Y(v.nh3)} /><L x={X(1268)} y={44} anchor="end">{n ? "window" : "window of the decision"}</L><L x={R - 4} y={Y(NOX_PPM) - 6} anchor="end" fill={HEAT}>oxides allowed</L><L x={R - 4} y={Y(SLIP_PPM) - 6} anchor="end" fill={COLD}>slip allowed</L>
      </svg>
      <Key items={[{ color: HEAT, name: "nitrogen oxides" }, { color: COLD, name: "ammonia" }, { color: WORK, name: "nitrous oxide" }]} />
    </Frame>
  );
}

// ---- 8. cold --------------------------------------------------------------------------------------------------------------------

const BARS = [[PRESSURES[0], HEAT, "1 bar"], [PRESSURES[1], FLOW, "2.6 bar, the plant"], [PRESSURES[2], COLD, "10 bar"]] as const;
export function ColdFigure({ narrow }: Drawn): JSX.Element {
  const n = useNarrow(narrow), R = W(n) - 16, X = scale(175, 325, 50, R), Y = logScale(8, 1e6, 246, 28), lim = LEVELS.tvoc[1];
  return (
    <Frame id="cold" caption={`Organic carbon left in the dry gas of the acetone plant after cooling, on a logarithmic axis, at three pressures.  Dots: runs.  The dashed line is the level, ${lim} mg of carbon.  WATER FREEZES AT 273 K, and the runs do not know it: in the shaded range ice can grow on the tubes, and the calculation keeps all the water liquid.  Dotted line at the left: acetone itself freezes, ${f(FREEZE, 0)} K.`}>
      <svg viewBox={`0 0 ${W(n)} 290`} style={wide(620)} role="img" aria-label="Organic carbon left in the gas against temperature at three pressures, with the range in which water can freeze">
        <rect x={50} y={28} width={X(273.15) - 50} height={218} fill={COLD} opacity={0.1} /><line x1={X(273.15)} x2={X(273.15)} y1={246} y2={28} stroke={COLD} strokeDasharray="3 4" />
        <LogY Y={Y} x0={50} x1={R} ticks={[[10, "10"], [100, "100"], [1000, "1000"], [1e4, "10 000"], [1e5, "10⁵"], [1e6, "10⁶"]]} />
        <Axes x0={50} x1={R} y0={246} y1={28} X={X} Y={Y} xt={n ? [180, 220, 260, 300] : [180, 200, 220, 240, 260, 280, 300, 320]} yt={[]} xname="temperature of the condenser, K" yname="carbon left, mg/Nm³" />
        <line x1={50} x2={R} y1={Y(lim)} y2={Y(lim)} stroke={LOSS} strokeWidth={2} strokeDasharray="6 4" /><L x={R - 4} y={Y(lim) - 6} anchor="end" fill={LOSS}>level {lim}</L>
        {BARS.map(([p, c]) => { const q = coldLine(p).map((r): Pt => [X(r.t), Y(r.carbon)]); return <g key={p}><path d={line(q)} fill="none" stroke={c} strokeWidth={2.2} /><Dots p={q} color={c} data={`p${p}`} /></g>; })}
        <L x={56} y={44} fill={COLD}>below 273 K: ice possible,</L><L x={56} y={58} fill={COLD}>not in the runs</L><line x1={X(FREEZE)} x2={X(FREEZE)} y1={246} y2={66} stroke={INK} strokeWidth={1.4} strokeDasharray="1 4" />
      </svg>
      <Key items={BARS.map(([, color, name]) => ({ color, name }))} />
    </Frame>
  );
}

// ---- 9. the packed bed ------------------------------------------------------------------------------------------------------------

export function WashFigure({ narrow }: Drawn): JSX.Element {
  const n = useNarrow(narrow), R = W(n) - 16, X = scale(0, n ? 7.2 : 6.4, 50, R), Y = logScale(0.1, 1e5, 246, 28), rows = WASH.filter((r) => r.water === 120), more = wash(4, 200), start: Pt = [X(0), Y(wash(4).in)], p = rows.map((r): Pt => [X(r.height), Y(r.mg)]), [lo, hi] = LEVELS.nh3;
  return (
    <Frame id="wash" caption="Ammonia left in the gas against the height of the bed, on a logarithmic axis.  Dots: runs with 120 kmol/h of water.  Square: the same 4 m with 200.  The first point is the gas that enters.  Shaded: the range of the decision, from which a permit takes one value.">
      <svg viewBox={`0 0 ${W(n)} 290`} style={wide(620)} role="img" aria-label="Ammonia left in the gas against bed height, with the range of the decision">
        <rect x={50} y={Y(hi)} width={R - 50} height={Y(lo) - Y(hi)} fill={LOSS} opacity={0.2} />
        <LogY Y={Y} x0={50} x1={R} ticks={[[0.1, "0.1"], [1, "1"], [10, "10"], [100, "100"], [1000, "1000"], [1e4, "10 000"], [1e5, "10⁵"]]} />
        <Axes x0={50} x1={R} y0={246} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[]} xname="height of the packed bed, m" yname="ammonia left, mg/Nm³" />
        <path d={line([start, ...p])} fill="none" stroke={COLD} strokeWidth={2.4} /><Dots p={[start, ...p]} color={COLD} data="wash" />
        <rect x={X(4) - 4} y={Y(more.mg) - 4} width={8} height={8} fill={WORK} /><L x={X(4) - 9} y={Y(more.mg) + 4} anchor="end" fill={WORK}>more water</L>
        <L x={X(0) + 9} y={Y(wash(4).in) + 2}>{k(wash(4).in, 3)} enter</L><L x={X(4) + 9} y={Y(wash(4).mg) - 6}>4 m: {f(wash(4).mg, 1)}</L><L x={X(5) + 9} y={Y(wash(5).mg) - 5}>5 m: {f(wash(5).mg, 1)}</L><L x={56} y={Y(4.5) + 4} fill={LOSS}>level, {lo} to {hi}</L>
      </svg>
    </Frame>
  );
}

// ---- 10. two trains ----------------------------------------------------------------------------------------------------------------------

export function TrainsFigure({ narrow }: Drawn): JSX.Element {
  const n = useNarrow(narrow);
  const box = (x: number, y: number, name: readonly string[], w = 88): JSX.Element => <g key={`${x}-${y}`}><rect x={x} y={y} width={w} height={46} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.6} />{name.map((s, i) => <T key={s} x={x + w / 2} y={y + (name.length === 1 ? 27 : 20) + 14 * i}>{s}</T>)}</g>;
  const down = (x: number, y: number, c: string, name: readonly string[]): JSX.Element => <g key={`d${x}-${y}`}><Thin from={[x, y]} to={[x, y + 30]} color={c} width={2.4} />{name.map((s, i) => <T key={s} x={x} y={y + 44 + 14 * i}>{s}</T>)}</g>;
  return (
    <Frame id="trains" caption="The trains chosen for two gases, a sketch.  Arrows down: what each step leaves beside the gas.  The two meet in one furnace, whose heat the plant uses.  The nitrogen oxides are written without an amount, because it is not known here.">
      {n ? <svg viewBox="0 0 300 336" style={wide(420)} role="img" aria-label="Acetone gas through a condenser, and purge, both into a furnace and a stack">
        <L x={4} y={20} bold>acetone gas</L><Band pts={[[4, 53], [78, 53]]} w={5} color={FLOW} head />{box(80, 30, ["condenser", "253 K"])}{down(124, 78, FLOW, ["acetone, water", "to separation"])}
        <Band pts={[[170, 53], [206, 53], [206, 204]]} w={5} color={HEAT} head /><L x={176} y={43}>hydrogen</L>
        <L x={4} y={192} bold>purge, methane</L><L x={4} y={206}>with benzene</L><Band pts={[[4, 229], [156, 229]]} w={5} color={HEAT} head />
        {box(158, 206, ["furnace"])}<Thin from={[158, 244]} to={[118, 268]} color={HEAT} width={2.4} /><L x={114} y={282} anchor="end">heat used</L>{down(202, 254, WORK, ["carbon dioxide,", "nitrogen oxides"])}
        <Band pts={[[246, 229], [276, 229]]} w={5} color={DIM} /><rect x={276} y={186} width={14} height={92} fill={DIM} fillOpacity={0.35} stroke={INK} /><L x={296} y={178} anchor="end">stack</L>
      </svg> : <svg viewBox="0 0 430 236" style={wide(680)} role="img" aria-label="Acetone gas through a condenser, and purge, both into a furnace and a stack">
        <L x={8} y={20} bold>acetone gas</L><Band pts={[[8, 53], [92, 53]]} w={5} color={FLOW} head />{box(94, 30, ["condenser", "253 K"])}{down(138, 78, FLOW, ["acetone, water", "to separation"])}
        <Band pts={[[184, 53], [286, 53], [286, 100]]} w={5} color={HEAT} head /><L x={190} y={43}>hydrogen</L>
        <L x={8} y={152} bold>purge, methane</L><L x={8} y={166}>with benzene</L><Band pts={[[8, 177], [196, 177], [196, 125], [240, 125]]} w={5} color={HEAT} head />
        {box(242, 102, ["furnace"])}<Thin from={[330, 116]} to={[368, 90]} color={HEAT} width={2.4} /><L x={424} y={84} anchor="end">heat used</L>{down(286, 150, WORK, ["carbon dioxide,", "nitrogen oxides"])}
        <Band pts={[[330, 134], [396, 134]]} w={5} color={DIM} /><rect x={396} y={104} width={14} height={92} fill={DIM} fillOpacity={0.35} stroke={INK} /><T x={403} y={212}>stack</T>
      </svg>}
    </Frame>
  );
}

export const FIGURE_IDS = ["gases", "oxygen", "stack", "flame", "lean", "clock", "window", "cold", "wash", "trains"] as const;
