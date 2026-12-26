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
  EffluentTreatmentFigures -- the drawings of the chapter `effluent-treatment`
  (BACKLOG C206), plain SVG on the shared marks.  Every length that stands for a
  quantity and every printed number comes from effluentTreatmentFacts.ts; the
  train of section 3 and the clarifier of section 6 are sketches.
\*---------------------------------------------------------------------------*/

import {
  BASIN, CALCITE, CALCIUM, FEED, K_NH3, LIMITS, NEUTRAL, NEUTRAL_KG, PATH, STREAMS, STRIP, T_WASHOUT, W_ACETONE, W_ANILINE, basin, EVAPORATION, doseRow, doubling, f, factor, g, halving, k, kremserLeft, leftAt, needed, removed, type AcidKind, type Boundary, type Family,
} from "./effluentTreatmentFacts.js";
import { Axes, Band, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * Math.log(v / d0) / Math.log(d1 / d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11, bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
/** Grid and labels of a logarithmic axis; the names of the ticks are given, because 10 000 is easier to read with a space. */
const LogX = ({ X, ticks, y0, y1, x1, name }: { X: (v: number) => number; ticks: readonly number[]; y0: number; y1: number; x1: number; name: string }): JSX.Element => (
  <g>{ticks.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={y0} y2={y1} stroke={DIM} strokeOpacity={0.22} /><line x1={X(v)} x2={X(v)} y1={y0} y2={y0 + 4} stroke={INK} /><T x={X(v)} y={y0 + 16}>{v < 1 ? v : k(v, 6)}</T></g>)}
    <T x={x1} y={y0 + 31} anchor="end" fill={DIM}>{name}</T></g>
);

// ---- 1. what leaves the plants -----------------------------------------------------------------------------

const PLANT_NAME: Record<string, string> = {
  aniline01_gas_phase: "aniline plant", ChemicalPlantTutorial: "ethanol plant", acetonePlant: "acetone plant", swro01_campoDalias: "desalination plant", lithiumBrinePlant: "lithium plant",
  ammonia02_full_plant: "large ammonia plant", ammoniaPEQ_baseCase: "ammonia plant", hda: "benzene plant", aceticAcid02_plant: "acetic acid plant",
};
const STREAM_NAME: Record<string, string> = { wasteWater: "waste water", waterProduct: "waste water", spentBrine: "brine", raffinate: "brine", purge: "purge", Purge: "purge", offgas: "vent", FlashGas: "flash gas" };
const FAMILY: Record<Family, { color: string; name: string }> = { water: { color: COLD, name: "water with an organic" }, brine: { color: FLOW, name: "brine" }, gas: { color: HEAT, name: "gas" } };
const SPECIES: Record<string, string> = { NaCl: "salts", ethanol: "ethanol and sugar", NH3: "ammonia", benzene: "benzene and toluene", CO: "carbon monoxide", aceticAcid: "acetic acid and carbon monoxide", isopropanol: "isopropanol" };
export const plantName = (r: Boundary): string => PLANT_NAME[r.case]!;
const mainSpecies = (r: Boundary): string => { const s = Object.keys(r.species)[0]!; return r.family === "brine" ? "salts" : SPECIES[s] ?? s; };

export function StreamsFigure(): JSX.Element {
  const rows = (["water", "brine", "gas"] as const).flatMap((q) => STREAMS.filter((r) => r.family === q).sort((a, b) => b.unwanted - a.unwanted));
  const X = logScale(5, 3e6, 12, 400), h = 31, y1 = 22, y0 = y1 + rows.length * h + 2, ticks = [10, 1e3, 1e5];
  return (
    <Frame id="streams" caption={`Unwanted substances in ${rows.length} streams that leave the plants of the tutorials, in kilograms per hour on a logarithmic axis: each step between two marks is a factor of a hundred.  The length says how much there is and nothing about how harmful it is.`}>
      <svg viewBox={`0 0 430 ${y0 + 38}`} style={wide(640)} role="img" aria-label="Mass per hour of the unwanted substances in the outgoing streams of the tutorial plants">
        <LogX X={X} ticks={ticks} y0={y0} y1={y1 - 4} x1={418} name="unwanted substances, kg/h" /><line x1={12} x2={418} y1={y0} y2={y0} stroke={INK} />
        {rows.map((r, i) => (
          <g key={`${r.case}-${r.stream}`} data-stream={r.stream} data-kg={r.unwanted}>
            <rect x={12} y={y1 + i * h + 11} width={X(r.unwanted) - 12} height={12} fill={FAMILY[r.family].color} />
            <L x={12} y={y1 + i * h + 7} bold={r.case.startsWith("aniline")}>{plantName(r)}: {STREAM_NAME[r.stream]} with {mainSpecies(r)}</L>
            <L x={X(r.unwanted) + 5} y={y1 + i * h + 21}>{k(r.unwanted, 3)}</L>
          </g>
        ))}
      </svg>
      <Key items={(["water", "brine", "gas"] as const).map((q) => FAMILY[q])} />
    </Frame>
  );
}

// ---- 2. the efficiency that a limit asks for -------------------------------------------------------------------

export function EfficiencyFigure(): JSX.Element {
  const X = logScale(100, 2e5, 46, 414), Y = scale(0, 100, 246, 28), limits = [[30, COLD], [100, FLOW], [300, HEAT]] as const, end = 2e5;
  const curve = (lim: number): Pt[] => Array.from({ length: 61 }, (_, i) => Math.max(lim, 100) * (end / Math.max(lim, 100)) ** (i / 60)).map((c): Pt => [X(c), Y(100 * needed(c, lim))]);
  const marks = [{ c: 500, n: ["sewage,", "500 mg/L"], y: 178, a: "start" as const, dx: 6 }, { c: W_ANILINE.cod, n: ["aniline", "water"], y: 130, a: "end" as const, dx: -6 }];
  return (
    <Frame id="efficiency" caption={`Part of the oxygen demand that has to be removed, against the strength of the water, for three limits.  The aniline water (${k(W_ANILINE.cod, 3)} mg/L) and the acetone plant's water (${k(W_ACETONE.cod, 3)} mg/L) stand so close together that one line marks both.`}>
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Abatement efficiency against inlet concentration for limits of 30, 100 and 300 milligrams per liter">
        <Axes x0={46} x1={414} y0={246} y1={28} X={X} Y={Y} xt={[]} yt={[0, 20, 40, 60, 80, 100]} yname="efficiency needed, %" />
        <LogX X={X} ticks={[100, 1000, 10000, 100000]} y0={246} y1={28} x1={414} name="oxygen demand before treatment, mg/L" />
        {marks.map((m) => <g key={m.c}><line x1={X(m.c)} x2={X(m.c)} y1={246} y2={28} stroke={INK} strokeDasharray="5 4" />{m.n.map((s, i) => <L key={s} x={X(m.c) + m.dx} y={m.y + i * 14} anchor={m.a}>{s}</L>)}</g>)}
        {limits.map(([lim, c]) => <path key={lim} d={line(curve(lim))} fill="none" stroke={c} strokeWidth={2.4} />)}
        <circle cx={X(500)} cy={Y(100 * needed(500, 100))} r={4.5} fill={FLOW} stroke={PAPER} /><L x={X(500) + 8} y={Y(80) + 15}>{f(100 * needed(500, 100), 0)} %</L>
        <circle cx={X(W_ANILINE.cod)} cy={Y(100 * needed(W_ANILINE.cod, 100))} r={4.5} fill={FLOW} stroke={PAPER} /><L x={X(W_ANILINE.cod) - 6} y={Y(100) + 19} anchor="end">{f(100 * needed(W_ANILINE.cod, 100), 1)} %</L>
      </svg>
      <Key items={limits.map(([lim, color]) => ({ color, name: `limit ${lim} mg/L` }))} />
    </Frame>
  );
}

// ---- 3. the train ---------------------------------------------------------------------------------------------------

export function TrainFigure(): JSX.Element {
  const w = 76, gap = 8, x0 = 9, X = (i: number): number => x0 + i * (w + gap), boxes: { id: string; name: string[]; out: string[]; color: string; ours: boolean }[] = [
    { id: "recover", name: ["recover", "the product"], out: ["product"], color: FLOW, ours: true },
    { id: "neutralize", name: ["even out,", "neutralize"], out: [], color: INK, ours: false },
    { id: "solids", name: ["take out", "the solids"], out: ["mud"], color: WORK, ours: false },
    { id: "organisms", name: ["let organ-", "isms eat"], out: ["sludge", "and gas"], color: WORK, ours: true },
    { id: "polish", name: ["polish"], out: ["spent", "carbon,", "brine"], color: WORK, ours: false },
  ];
  return (
    <Frame id="train" caption="The usual order of the steps, from strong water to weak and from coarse to fine.  Arrows down: what leaves each step beside the water.  Filled boxes: the steps that the aniline water takes in this chapter.  The salt made in neutralization stays in the water, so that box stands without an arrow.">
      <svg viewBox="0 0 430 178" style={wide(680)} role="img" aria-label="Five treatment steps in a row with the second outlet of each step drawn downward">
        <Band pts={[[9, 24], [424, 24]]} w={5} color={COLD} head /><L x={12} y={14}>strong</L><L x={418} y={14} anchor="end">to the river</L>
        {boxes.map((b, i) => (
          <g key={b.id} data-step={b.id}>
            <rect x={X(i)} y={40} width={w} height={48} rx={6} fill={b.ours ? COLD : PAPER} fillOpacity={b.ours ? 0.16 : 1} stroke={INK} strokeWidth={b.ours ? 2 : 1.2} />
            {b.name.map((s, j) => <T key={s} x={X(i) + w / 2} y={(b.name.length === 1 ? 68 : 61) + j * 14} bold={b.ours}>{s}</T>)}
            {b.out.length > 0 && <Thin from={[X(i) + w / 2, 90]} to={[X(i) + w / 2, 122]} color={b.color} width={2.4} />}
            {b.out.map((s, j) => <T key={s} x={X(i) + w / 2} y={138 + j * 14}>{s}</T>)}
          </g>
        ))}
      </svg>
    </Frame>
  );
}

// ---- 4. pH against the dose -------------------------------------------------------------------------------------------

const ACID: Record<AcidKind, { color: string; name: string }> = { strong: { color: HEAT, name: "hydrochloric acid" }, mixed: { color: COLD, name: "half hydrochloric, half acetic acid" } };

export function PhFigure({ kind, dose }: { kind: AcidKind; dose: number }): JSX.Element {
  const Y = scale(0, 12, 226, 28), at = doseRow(kind, dose);
  const panel = (id: string, lo: number, hi: number, xt: number[], x0: number, x1: number): JSX.Element => {
    const X = scale(lo, hi, x0, x1);
    return (
      <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label={`pH against moles of base per mole of acid, from ${lo} to ${hi}`} data-panel={id}>
        <rect x={x0} y={Y(9)} width={x1 - x0} height={Y(6) - Y(9)} fill={FLOW} opacity={0.2} />
        <Axes x0={x0} x1={x1} y0={226} y1={28} X={X} Y={Y} xt={xt} yt={[0, 2, 4, 6, 8, 10, 12]} xname="base added per mole of acid" yname="pH" />
        {(["strong", "mixed"] as const).map((q) => {
          const p = NEUTRAL[q].filter((r) => r.dose >= lo - 1e-9 && r.dose <= hi + 1e-9).map((r): Pt => [X(r.dose), Y(r.pH)]);
          return <g key={q}><path d={line(p)} fill="none" stroke={ACID[q].color} strokeWidth={2.2} />{p.map(([x, y]) => <circle key={x} cx={x} cy={y} r={3.2} fill={ACID[q].color} />)}</g>;
        })}
        {id === "whole" ? <L x={x0 + 8} y={Y(7.5) + 4}>discharge, pH 6 to 9</L> : <L x={x1 - 6} y={Y(6.6) + 4} anchor="end">discharge</L>}
        {dose >= lo - 1e-9 && dose <= hi + 1e-9 && <circle cx={X(dose)} cy={Y(at.pH)} r={6.5} fill="none" stroke={INK} strokeWidth={2} />}
      </svg>
    );
  };
  return (
    <Frame id="ph" caption={`pH of the mixed water against the base added, for one kilomole of acid in ${f(NEUTRAL_KG / 1000, 0)} tonnes of mixed water.  The dots are runs; the straight pieces between them only guide the eye.  Second plot: the last percent before the full dose and the first one after it.  The ring marks the dose chosen above.`}>
      <Panels>{panel("whole", -0.04, 1.12, [0, 0.25, 0.5, 0.75, 1], 46, 286)}{panel("zoom", 0.988, 1.012, [-2, -1, 0, 1, 2].map((i) => 1 + i / 200), 46, 286)}</Panels>
      <Key items={(["strong", "mixed"] as const).map((q) => ACID[q])} />
    </Frame>
  );
}

// ---- 5. the stripper -----------------------------------------------------------------------------------------------------

export function StripFigure(): JSX.Element {
  const X = scale(0, 210, 46, 414), Y = scale(0, 100, 246, 28), curve = (N: number): Pt[] => Array.from({ length: 106 }, (_, i) => 2 * i).map((G): Pt => [X(G), Y(G === 0 ? 0 : 100 * (1 - kremserLeft(factor(G), N)))]);
  const G1 = 100 / K_NH3;
  return (
    <Frame id="strip" caption={`Ammonia removed from 100 kmol/h of water at 330 K, against the flow of nitrogen.  Lines: Kremser's equation with the equilibrium of the hot feed (K = ${f(K_NH3, 2)}).  Dots: runs with a heat balance on every stage.  To the left of the dashed line the stripping factor is below one.  The runs keep all the water liquid.  A saturated gas would carry about ${f(EVAPORATION.water, 1)} kmol/h of water away at 100 kmol/h of nitrogen, and the tower would be colder still.`}>
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Ammonia removed against gas flow, by the Kremser equation and by the runs, with 6 and 20 stages">
        <Axes x0={46} x1={414} y0={246} y1={28} X={X} Y={Y} xt={[0, 50, 100, 150, 200]} yt={[0, 20, 40, 60, 80, 100]} xname="nitrogen, kmol/h" yname="ammonia removed, %" />
        <line x1={X(G1)} x2={X(G1)} y1={246} y2={28} stroke={INK} strokeDasharray="5 4" /><L x={X(G1) + 6} y={232}>stripping factor 1</L>
        <path d={line(curve(6))} fill="none" stroke={HEAT} strokeWidth={2.2} /><path d={line(curve(20))} fill="none" stroke={COLD} strokeWidth={1.8} strokeDasharray="6 3" />
        {STRIP.filter((r) => r.stages !== 2).map((r) => <circle key={`${r.gas}-${r.stages}`} data-removed={removed(r)} cx={X(r.gas)} cy={Y(100 * removed(r))} r={4.6} fill={r.stages === 6 ? HEAT : COLD} stroke={PAPER} />)}
        <L x={X(56)} y={Y(100 * removed(STRIP.find((r) => r.gas === 50)!)) + 20}>the water cooled</L><L x={X(56)} y={Y(100 * removed(STRIP.find((r) => r.gas === 50)!)) + 34}>to {f(STRIP.find((r) => r.gas === 50)!.tOut, 0)} K</L>
      </svg>
      <Key items={[{ color: HEAT, name: "6 stages" }, { color: COLD, name: "20 stages" }]} />
    </Frame>
  );
}

// ---- 6. calcium ---------------------------------------------------------------------------------------------------------------

export function CalciumFigure(): JSX.Element {
  const w = scale(0, CALCITE.in, 0, 30), mol = (v: number): string => `${f(1000 * v, 1)} mol/h`;
  return (
    <Frame id="calcium" caption="Calcium through a vessel in which calcite forms and settles, a sketch.  The widths of the three bands are the flows of calcium.  The gas that leaves is mostly carbon dioxide; it carries no calcium.">
      <svg viewBox="0 0 430 232" style={wide(620)} role="img" aria-label="Calcium that enters a settling vessel and leaves dissolved and as a solid">
        <path d="M150,58L300,58L300,112L243,166L207,166L150,112Z" fill={COLD} fillOpacity={0.14} stroke={INK} strokeWidth={1.6} /><path d="M176,137L274,137L243,166L207,166Z" fill={WORK} fillOpacity={0.5} />
        <Band pts={[[30, 86], [150, 86]]} w={w(CALCITE.in)} color={COLD} head /><Band pts={[[300, 86], [404, 86]]} w={w(CALCITE.dissolved)} color={COLD} head /><Band pts={[[225, 166], [225, 206]]} w={w(CALCITE.solid)} color={WORK} head />
        <Thin from={[225, 56]} to={[225, 24]} color={DIM} width={1.8} /><L x={233} y={34} fill={DIM}>carbon dioxide</L>
        <L x={30} y={50} bold>{mol(CALCITE.in)}</L><L x={30} y={64}>calcium in</L><L x={404} y={58} anchor="end" bold>{mol(CALCITE.dissolved)}</L><L x={404} y={72} anchor="end">dissolved</L>
        <L x={246} y={192} bold>{mol(CALCITE.solid)}</L><L x={246} y={206}>in {f(CALCIUM.calcite, 2)} kg/h of calcite</L><T x={225} y={90}>calcite falls</T><T x={225} y={104}>out at pH {f(CALCITE.pH, 1)}</T>
      </svg>
    </Frame>
  );
}

// ---- 7. washout and sludge age ---------------------------------------------------------------------------------------------------

export function AgeFigure({ age }: { age: number }): JSX.Element {
  const X1 = scale(0, 0.5, 46, 286), Y1 = scale(0, 10, 226, 28), twice = doubling(FEED), X = logScale(0.15, 30, 46, 286), Y = logScale(1, 1000, 226, 28), r = basin(age), wall = X(T_WASHOUT);
  const ages = Array.from({ length: 80 }, (_, i) => T_WASHOUT * (30 / T_WASHOUT) ** (i / 79));
  return (
    <Frame id="age" caption={`Sewage kinetics at 20 °C, a tank WITHOUT a settler, feed of ${FEED} mg/L.  First plot: the time in which the organisms double, and the time in which the outflow removes half of them.  They cross at ${f(T_WASHOUT, 2)} days.  Second plot: oxygen demand left in the water.  Dots: runs.  Line: the formula of this section.  The ring marks the age chosen above.`}>
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Doubling time of the organisms and time to lose half of them against the residence time">
          <rect x={46} y={28} width={X1(T_WASHOUT) - 46} height={198} fill={LOSS} opacity={0.14} />
          <Axes x0={46} x1={286} y0={226} y1={28} X={X1} Y={Y1} xt={[0, 0.1, 0.2, 0.3, 0.4, 0.5]} yt={[0, 2, 4, 6, 8, 10]} xname="time in the tank, days" yname="hours" />
          <line x1={46} x2={286} y1={Y1(twice)} y2={Y1(twice)} stroke={FLOW} strokeWidth={2.4} /><line x1={46} y1={Y1(0)} x2={286} y2={Y1(halving(0.5))} stroke={HEAT} strokeWidth={2.4} />
          <L x={282} y={Y1(twice) + 16} anchor="end" fill={FLOW}>to double: {f(twice, 1)} h</L><L x={X1(0.41)} y={Y1(8)} anchor="end" fill={HEAT}>to lose half</L>
          <T x={X1(T_WASHOUT / 2)} y={46} fill={LOSS}>washed out</T><T x={X1(0.4)} y={210}>they stay</T><circle cx={X1(T_WASHOUT)} cy={Y1(twice)} r={4.6} fill={INK} />
        </svg>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Oxygen demand left in the water against the sludge age, on logarithmic axes">
          <rect x={46} y={28} width={wall - 46} height={198} fill={LOSS} opacity={0.14} />
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={[0.3, 1, 3, 10, 30]} yt={[1, 10, 100, 1000]} xname="sludge age, days" yname="oxygen demand left, mg/L" />
          <path d={line(ages.map((t): Pt => [X(t), Y(leftAt(t))]))} fill="none" stroke={FLOW} strokeWidth={2} />
          <line x1={46} x2={wall} y1={Y(FEED)} y2={Y(FEED)} stroke={FLOW} strokeWidth={2} />
          {BASIN.map((q) => <circle key={q.age} data-left={q.S} cx={X(q.age)} cy={Y(q.S)} r={4} fill={FLOW} stroke={PAPER} />)}
          <circle cx={X(r.age)} cy={Y(r.S)} r={7} fill="none" stroke={INK} strokeWidth={2} /><L x={X(r.age) + (age > 8 ? 6 : 10)} y={Y(r.S) - (age > 8 ? 24 : 11)} anchor={age > 8 ? "end" : "start"}>{g(r.S, r.S < 10 ? 2 : 3)} mg/L</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 8. oxygen, sludge and what is left ------------------------------------------------------------------------------------------------

export function BarsFigure({ age }: { age: number }): JSX.Element {
  const rows = BASIN, Y = scale(0, 50, 226, 28), w = 30, step = 41, x = (i: number): number => 53 + i * step;
  const parts = (r: (typeof rows)[number]): { v: number; c: string }[] => [{ v: r.S / 10, c: COLD }, { v: r.sludge, c: WORK }, { v: r.oxygen, c: HEAT }];
  return (
    <Frame id="bars" caption="Where the 50 kg/h of oxygen demand go, against the sludge age, for the runs of the previous section (sewage kinetics, a tank without a settler).  Below 0.24 days everything passes through.  All the bars are equally high.">
      <svg viewBox="0 0 430 270" style={wide(620)} role="img" aria-label="Stacked bars of oxygen demand left in the water, in the sludge and burned with oxygen, against sludge age">
        <Axes x0={46} x1={420} y0={226} y1={28} X={(v) => v} Y={Y} xt={[]} yt={[0, 10, 20, 30, 40, 50]} yname="oxygen demand, kg/h" />
        {rows.map((r, i) => { let y = 0; return (
          <g key={r.age} data-age={r.age}>
            {parts(r).map((p) => { const top = y + p.v, el = <rect key={p.c} data-part={p.v} x={x(i)} y={Y(top)} width={w} height={Y(y) - Y(top)} fill={p.c} />; y = top; return el; })}
            {r.age === age && <rect x={x(i) - 3} y={Y(y) - 3} width={w + 6} height={Y(0) - Y(y) + 6} fill="none" stroke={INK} strokeWidth={2} />}
            {r.sludge > 8 && <T x={x(i) + w / 2} y={(Y(r.S / 10) + Y(r.S / 10 + r.sludge)) / 2 + 4} fill={PAPER} bold>{f(r.sludge, 0)}</T>}{r.oxygen > 8 && <T x={x(i) + w / 2} y={(Y(r.S / 10 + r.sludge) + Y(50)) / 2 + 4} fill={PAPER} bold>{f(r.oxygen, 0)}</T>}
            <T x={x(i) + w / 2} y={242} bold={r.age === age}>{r.age}</T>
          </g>); })}
        <T x={420} y={258} anchor="end" fill={DIM}>sludge age, days</T>
      </svg>
      <Key items={[{ color: HEAT, name: "burned with oxygen" }, { color: WORK, name: "sludge" }, { color: COLD, name: "left in the water" }]} />
    </Frame>
  );
}

// ---- 9. the path of the aniline water -------------------------------------------------------------------------------------------------------

export function PathFigure(): JSX.Element {
  const Y = logScale(1, 1e6, 246, 28), x = [60, 156, 252, 348], w = 58, rows = [
    { id: "plant", v: W_ANILINE.cod, c: COLD, n: ["leaves the", "plant"] }, { id: "stripped", v: PATH.cod, c: COLD, n: ["after the", "steam"] }, { id: "dissolved", v: PATH.S, c: COLD, n: ["after the", "basin"] }, { id: "solids", v: PATH.solids, c: WORK, n: ["in escaped", "solids"] }];
  return (
    <Frame id="path" caption={`Oxygen demand of the aniline water along the chosen route, on a logarithmic axis.  After the steam: one percent of the strength is left, by Kremser's equation with the volatility of the run at the boiling point.  After the basin: sewage kinetics at a sludge age of 5 days, an order of size and no forecast.  Last bar: ${LIMITS.tssHigh} mg/L of organisms, the most solids of the range in the decision.`}>
      <svg viewBox="0 0 430 296" style={wide(620)} role="img" aria-label="Oxygen demand of the aniline water before and after each step, with the limit of 100 milligrams per liter">
        <Axes x0={46} x1={420} y0={246} y1={28} X={(v) => v} Y={Y} xt={[]} yt={[]} yname="oxygen demand, mg/L" />
        {[1, 10, 100, 1e3, 1e4, 1e5, 1e6].map((v) => <g key={v}><line x1={46} x2={420} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.22} /><T x={42} y={Y(v) + 4} anchor="end">{v >= 1e6 ? "10⁶" : v >= 1e5 ? "10⁵" : k(v, 6)}</T></g>)}
        {rows.map((r, i) => <g key={r.id} data-path={r.id} data-cod={r.v}><rect x={x[i]} y={Y(r.v)} width={w} height={Y(1) - Y(r.v)} fill={r.c} />{r.id === "solids" ? <T x={x[i]! + w / 2} y={Y(r.v) + 16} bold fill={PAPER}>{k(r.v, 2)}</T> : <L x={x[i]! + w / 2} y={Y(r.v) - 7} anchor="middle" bold>{k(r.v, r.v < 10 ? 1 : 2)}</L>}{r.n.map((s, j) => <T key={s} x={x[i]! + w / 2} y={262 + j * 14}>{s}</T>)}</g>)}
        {[0, 1].map((i) => <Thin key={i} from={[x[i]! + w + 6, Y(rows[i]!.v) + 8]} to={[x[i + 1]! - 6, Y(rows[i + 1]!.v) - 10]} color={DIM} />)}
        <line x1={46} x2={420} y1={Y(LIMITS.codHigh)} y2={Y(LIMITS.codHigh)} stroke={LOSS} strokeWidth={2} strokeDasharray="6 4" /><L x={312} y={Y(LIMITS.codHigh) - 6} anchor="middle" fill={LOSS}>limit 100</L>
      </svg>
    </Frame>
  );
}

export const FIGURE_IDS = ["streams", "efficiency", "train", "ph", "strip", "calcium", "age", "bars", "path"] as const;
