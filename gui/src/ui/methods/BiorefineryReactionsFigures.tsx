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
  BiorefineryReactionsFigures -- the drawings of the chapter
  `biorefinery-reactions` (BACKLOG C215), plain SVG on the shared marks.  Every
  position and every printed number comes from biorefineryReactionsFacts.ts.
\*---------------------------------------------------------------------------*/

import {
  BAND, FORMULAS, H2_KNOB, ORGANIC, OUTSIDE, SPECIES, blend, carbonYield, electrons, energyYield, f, g, map, massYield, name, oxygenShare, pct, perCarbon, perElectron, perKg, point, route, sp,
  type Gas,
} from "./biorefineryReactionsFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
type Anchor = "start" | "middle" | "end";
const L = ({ x, y, children, fill = INK, anchor = "start", size = 12, bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: Anchor; size?: number; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;

// ---- 1. heat per kilogram against oxygen ---------------------------------------------------------------

/** Which points carry a name, and where it stands: dx, dy, anchor. */
const NAMED: Readonly<Record<string, readonly [number, number, Anchor]>> = {
  CH4: [9, 4, "start"], propane: [9, 2, "start"], nHexane: [9, 10, "start"], graphite: [9, 4, "start"], methylOleate: [9, 4, "start"], nButanol: [9, 4, "start"],
  ethanol: [9, -3, "start"], furfural: [-9, 12, "end"], methanol: [0, -10, "middle"], CO: [9, 5, "start"],
};

export function OxygenFigure(): JSX.Element {
  const X = scale(0, 66, 40, 416), Y = scale(0, 62, 300, 34), shown = SPECIES.filter((s) => s.id !== "H2");
  return (
    <Frame id="oxygen" caption={`Heat of combustion of one kilogram against the share of oxygen in its mass, pure species at 25 °C.  Hydrogen, with ${f(perKg(sp("H2")), 0)} MJ/kg, is far above the top.`}>
      <svg viewBox="0 0 430 340" style={wide(600)} role="img" aria-label="Higher heating value per kilogram against oxygen in percent of the mass">
        <Axes x0={40} x1={416} y0={300} y1={34} X={X} Y={Y} xt={[0, 10, 20, 30, 40, 50, 60]} yt={[0, 10, 20, 30, 40, 50, 60]} xname="oxygen, % of the mass" yname="higher heating value, MJ/kg" />
        {shown.map((s) => <circle key={s.id} data-species={s.id} cx={X(100 * oxygenShare(s))} cy={Y(perKg(s))} r={4.6} fill={s.O === 0 ? HEAT : FLOW} stroke={PAPER} />)}
        {shown.filter((s) => NAMED[s.id]).map((s) => { const [dx, dy, a] = NAMED[s.id]!; return <L key={s.id} x={X(100 * oxygenShare(s)) + dx} y={Y(perKg(s)) + dy} anchor={a}>{name(s.id)}</L>; })}
        <L x={X(50)} y={Y(17.4)} anchor="end">sugars, glycerol</L><L x={X(51.6)} y={Y(11.6)} anchor="end">acids</L>
        <Thin from={[X(16), Y(56)]} to={[X(16), Y(61.6)]} /><L x={X(18)} y={Y(57)}>hydrogen, {f(perKg(sp("H2")), 0)}</L>
      </svg>
    </Frame>
  );
}

// ---- 2. the three exits on the plane ---------------------------------------------------------------------

export type Exit = "water" | "hydrogen" | "CO2";
const PX = scale(0, 2.1, 40, 416), PY = scale(0, 4.2, 372, 34);
const at = (id: string): Pt => { const p = point(id); return [PX(p.x), PY(p.y)]; };
const EXITS: Readonly<Record<Exit, { color: string; caption: string; labels: Readonly<Record<string, readonly [number, number, Anchor]>> }>> = {
  water: { color: COLD, caption: "Water leaves: one step to the left and two down for each oxygen atom.  The line ends in pure carbon.  Cellulose stands on it as well, one water short of sugar.",
    labels: { glucose: [11, 5, "start"], cellulose: [11, 14, "start"], hydroxymethylfurfural: [11, 9, "start"], furfural: [11, 16, "start"], graphite: [14, -3, "start"] } },
  hydrogen: { color: WORK, caption: "Hydrogen comes in: straight up.  One molecule makes sorbitol out of glucose.  Six more come in while six waters leave, and the point moves straight to the left, to hexane.",
    labels: { glucose: [11, 9, "start"], sorbitol: [11, 0, "start"], nHexane: [8, 20, "start"], methylOleate: [11, 15, "start"] } },
  CO2: { color: HEAT, caption: "CO₂ leaves: glucose stays on the straight line between CO₂ and the product.  Ethanol is half as far from glucose as CO₂ is, so it holds twice as many of the carbon atoms, four of six.  Methane is as far as CO₂, so each takes half.",
    labels: { glucose: [11, -3, "start"], ethanol: [11, 0, "start"], CH4: [11, 3, "start"], CO2: [-4, -12, "end"] } },
};

function Arrow({ from, to, color, short = 8 }: { from: Pt; to: Pt; color: string; short?: number }): JSX.Element {
  const l = Math.hypot(to[0] - from[0], to[1] - from[1]), ux = (to[0] - from[0]) / l, uy = (to[1] - from[1]) / l, e: Pt = [to[0] - ux * short, to[1] - uy * short], b: Pt = [e[0] - ux * 12, e[1] - uy * 12];
  return (
    <g data-arrow="">
      <line x1={from[0] + ux * 7} y1={from[1] + uy * 7} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={4} />
      <polygon points={`${e[0]},${e[1]} ${b[0] - uy * 7},${b[1] + ux * 7} ${b[0] + uy * 7},${b[1] - ux * 7}`} fill={color} />
    </g>
  );
}

const KNOWN = SPECIES.filter((s) => s.C > 0), RINGS = FORMULAS.map((s) => s.id);
const planeAxes = <Axes x0={40} x1={416} y0={372} y1={34} X={PX} Y={PY} xt={[0, 0.5, 1, 1.5, 2]} yt={[0, 1, 2, 3, 4]} xname="oxygen atoms per carbon atom" yname="hydrogen atoms per carbon atom" />;

export function ExitsFigure({ exit }: { exit: Exit }): JSX.Element {
  const e = EXITS[exit], G = at("glucose"), lit = Object.keys(e.labels);
  return (
    <Frame id="exits" caption={e.caption}>
      <svg viewBox="0 0 430 412" style={wide(640)} role="img" aria-label={`Hydrogen per carbon against oxygen per carbon, with the arrow of the exit as ${exit === "CO2" ? "CO₂" : exit} from glucose`} data-exit={exit}>
        {planeAxes}
        {KNOWN.filter((s) => !lit.includes(s.id)).map((s) => <circle key={s.id} cx={at(s.id)[0]} cy={at(s.id)[1]} r={3.4} fill={DIM} opacity={0.55} />)}
        {RINGS.filter((id) => !lit.includes(id)).map((id) => <circle key={id} cx={at(id)[0]} cy={at(id)[1]} r={3.4} fill={PAPER} stroke={DIM} strokeWidth={1.3} />)}
        {exit === "water" && <><Arrow from={G} to={at("graphite")} color={e.color} /><L x={206} y={284} fill={e.color} size={15} bold>water out</L><L x={206} y={303} fill={DIM} size={14}>dehydration</L></>}
        {exit === "hydrogen" && <><Arrow from={G} to={at("sorbitol")} color={e.color} short={5} /><Arrow from={at("sorbitol")} to={at("nHexane")} color={e.color} /><L x={232} y={204} fill={e.color} size={15} bold>1 hydrogen in</L><L x={138} y={168} fill={e.color} size={15} anchor="middle" bold>6 hydrogen in, 6 water out</L></>}
        {exit === "CO2" && <><line x1={at("CO2")[0]} y1={at("CO2")[1]} x2={G[0]} y2={G[1]} stroke={e.color} strokeWidth={2} strokeDasharray="6 5" /><Arrow from={G} to={at("CH4")} color={e.color} /><L x={318} y={270} fill={e.color} size={15} bold>CO₂ out</L></>}
        {lit.map((id) => { const [x, y] = at(id), [dx, dy, a] = e.labels[id]!, ring = RINGS.includes(id); return (
          <g key={id} data-lit={id}><circle cx={x} cy={y} r={id === "glucose" ? 6.5 : 5} fill={ring ? PAPER : id === "glucose" ? INK : e.color} stroke={ring ? e.color : PAPER} strokeWidth={ring ? 2 : 1.2} />
            <L x={x + dx} y={y + dy} anchor={a} size={15} bold={id === "glucose"}>{id === "methylOleate" ? "fat and biodiesel" : id === "graphite" ? "carbon" : name(id)}</L></g>); })}
      </svg>
    </Frame>
  );
}

// ---- 3. heat against electrons ------------------------------------------------------------------------------

export function ElectronsFigure(): JSX.Element {
  const X = scale(0, 120, 46, 286), Y = scale(0, 14, 280, 28), mid = ORGANIC.reduce((s, q) => s + perElectron(q), 0) / ORGANIC.length;
  const rows = [...SPECIES].sort((a, b) => perElectron(a) - perElectron(b)), RX = scale(90, 150, 108, 288), top = 34, step = 12.4, end = top + rows.length * step;
  const label: Readonly<Record<string, readonly [number, number, Anchor]>> = { glucose: [8, 12, "start"], nHexane: [8, 12, "start"], sucrose: [8, 12, "start"], methylOleate: [-9, 0, "end"] };
  return (
    <Frame id="electrons" caption={`First plot: heating value of one mole against its electrons, with a line of ${f(mid, 0)} kJ per mole of electrons.  Second plot: the heating value divided by the electrons; the shaded band holds every compound of carbon with hydrogen.`}>
      <Panels>
        <svg viewBox="0 0 300 324" style={wide(420)} role="img" aria-label="Higher heating value per mole against the number of electrons">
          <Axes x0={46} x1={286} y0={280} y1={28} X={X} Y={Y} xt={[0, 20, 40, 60, 80, 100, 120]} yt={[0, 2, 4, 6, 8, 10, 12, 14]} xname="electrons per molecule" yname="heating value, MJ/mol" />
          <line x1={X(0)} y1={Y(0)} x2={X(118)} y2={Y(118 * mid / 1000)} stroke={DIM} strokeWidth={1.6} />
          {SPECIES.map((s) => <circle key={s.id} cx={X(electrons(s))} cy={Y(s.hhv / 1000)} r={4} fill={s.O > 0 ? FLOW : HEAT} stroke={PAPER} />)}
          {Object.entries(label).map(([id, [dx, dy, a]]) => <L key={id} x={X(electrons(sp(id))) + dx} y={Y(sp(id).hhv / 1000) + dy} anchor={a}>{name(id)}</L>)}
          <L x={X(107)} y={Y(9.6)} anchor="middle">octadecane</L><Thin from={[X(108.5), Y(10)]} to={[X(109.8), Y(11.6)]} />
        </svg>
        <svg viewBox={`0 0 300 ${Math.ceil(end + 38)}`} style={wide(420)} role="img" aria-label="Heating value per mole of electrons of each substance, sorted">
          <rect x={RX(BAND.low)} y={top - 6} width={RX(BAND.high) - RX(BAND.low)} height={end - top + 4} fill={FLOW} opacity={0.14} data-band="" />
          {[90, 100, 110, 120, 130, 140, 150].map((v) => <g key={v}><line x1={RX(v)} x2={RX(v)} y1={top - 6} y2={end - 2} stroke={DIM} strokeOpacity={0.22} /><T x={RX(v)} y={end + 12}>{v}</T></g>)}
          {rows.map((s, i) => { const y = top + i * step + 2, out = (OUTSIDE as readonly string[]).includes(s.id); return (
            <g key={s.id} data-row={s.id}><T x={102} y={y + 4} anchor="end" bold={out}>{name(s.id)}</T><circle cx={RX(perElectron(s))} cy={y} r={3.8} fill={out ? LOSS : FLOW} /></g>); })}
          <T x={288} y={end + 28} anchor="end" fill={DIM}>kJ per mole of electrons</T>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 4. three yields ------------------------------------------------------------------------------------------

export const YIELD_ROUTES = ["lactic", "ethanol", "butanol", "methane", "hexaneAlone", "char"] as const;
export function YieldsFigure(): JSX.Element {
  const X = scale(0, 1, 74, 372), group = 56, bars = [["mass", REJECT, massYield], ["carbon", FLOW, carbonYield], ["energy", HEAT, energyYield]] as const;
  return (
    <Frame id="yields" caption="Glucose turned completely into one product, without hydrogen from outside: the share of its mass, of its carbon and of its heating value that the product holds.">
      <svg viewBox={`0 0 430 ${YIELD_ROUTES.length * group + 10}`} style={wide(620)} role="img" aria-label="Mass, carbon and energy yields of six routes from glucose">
        <line x1={X(1)} x2={X(1)} y1={14} y2={YIELD_ROUTES.length * group + 4} stroke={INK} strokeDasharray="4 3" />
        {YIELD_ROUTES.map((id, i) => { const r = route(id), y = 12 + i * group; return (
          <g key={id} data-route={id}>
            <T x={8} y={y} anchor="start" size={12} bold>{r.label}</T>
            {bars.map(([n, c, v], k) => { const q = v(r); return (
              <g key={n}><T x={68} y={y + 13 + k * 12} anchor="end">{n}</T><rect x={X(0)} y={y + 4 + k * 12} width={X(q) - X(0)} height={10} fill={c} data-yield={q} /><L x={Math.max(X(q), q > 0.86 ? X(1) : 0) + 6} y={y + 13 + k * 12} size={11}>{pct(q, 0)} %</L></g>); })}
          </g>); })}
      </svg>
    </Frame>
  );
}

// ---- 5. the ceiling -----------------------------------------------------------------------------------------------

export function CeilingFigure(): JSX.Element {
  const X = scale(3, 8.4, 44, 416), Y = scale(0, 140, 300, 34), feeds = [["methylOleate", WORK, 7.3], ["glycerol", COLD, 7.35], ["glucose", FLOW, 5.0]] as const;
  const dots: readonly (readonly [string, string, number, number, Anchor])[] = [["ethanol", "ethanol", -9, 13, "end"], ["hexaneAlone", "hexane", -9, 34, "end"], ["methane", "methane", 12, 24, "end"]];
  const curve = (id: string): string => { const p: Pt[] = []; for (let v = 3; v <= 8.4; v += 0.05) { const y = 100 * perCarbon(id) / v; if (y <= 140) p.push([X(v), Y(y)]); } return line(p); };
  return (
    <Frame id="ceiling" caption="Largest carbon yield without hydrogen from outside, against the degree of reduction of the product, for three feeds.  The dots are products of glucose.  Above the dashed line the product takes in CO₂.">
      <svg viewBox="0 0 430 340" style={wide(620)} role="img" aria-label="Ceiling of the carbon yield against the degree of reduction of the product for glucose, glycerol and methyl oleate">
        <Axes x0={44} x1={416} y0={300} y1={34} X={X} Y={Y} xt={[3, 4, 5, 6, 7, 8]} yt={[0, 20, 40, 60, 80, 100, 120, 140]} xname="degree of reduction of the product" yname="carbon yield, %" />
        <line x1={44} x2={416} y1={Y(100)} y2={Y(100)} stroke={INK} strokeDasharray="5 4" />
        {feeds.map(([id, c]) => <path key={id} d={curve(id)} fill="none" stroke={c} strokeWidth={2.4} data-feed={id} />)}
        <L x={X(6.75)} y={Y(90)} fill={WORK}>methyl oleate</L><L x={X(5.42)} y={Y(88)} fill={COLD}>glycerol</L><L x={X(7.1)} y={Y(46)} anchor="middle" fill={FLOW}>glucose</L>
        <L x={X(3.62)} y={Y(87)} anchor="middle">succinic acid,</L><L x={X(3.62)} y={Y(80.5)} anchor="middle">{pct(carbonYield(route("succinic")), 0)} %</L><line x1={X(3.5)} x2={X(3.5)} y1={Y(110)} y2={Y(94)} stroke={INK} /><circle data-dot="succinic" cx={X(3.5)} cy={Y(100 * carbonYield(route("succinic")))} r={5} fill={FLOW} stroke={PAPER} strokeWidth={1.4} />
        <line x1={X(perCarbon("nHexane")) - 2} y1={Y(60)} x2={X(perCarbon("nHexane")) - 8} y2={Y(51.5)} stroke={INK} />
        {dots.map(([id, n, dx, dy, a]) => { const r = route(id), x = X(perCarbon(r.keep[0]![0])), y = Y(100 * carbonYield(r)); return <g key={id} data-dot={id}><circle cx={x} cy={y} r={5} fill={FLOW} stroke={PAPER} strokeWidth={1.4} /><L x={x + dx} y={y + dy} anchor={a}>{n}, {pct(carbonYield(r), 0)} %</L></g>; })}
      </svg>
    </Frame>
  );
}

// ---- 6. hydrogen bought --------------------------------------------------------------------------------------------

export function HydrogenFigure({ n }: { n: number }): JSX.Element {
  const b = blend(n), X = scale(0, 7, 46, 286), Y = scale(0, 100, 226, 28), M = sp("glucose").M, BY = scale(0, 30, 226, 28), full = blend(H2_KNOB.max);
  const inn = [{ id: "sugar", v: b.fromSugar / M, c: FLOW }, { id: "hydrogen", v: b.fromH2 / M, c: WORK }], out = [{ id: "hexane", v: b.product / M, c: HEAT }, { id: "heat", v: b.heat / M, c: REJECT }];
  const stack = (x: number, parts: readonly { id: string; v: number; c: string }[]): JSX.Element => (
    <g>{parts.map((p, i) => { const base = i ? parts[0]!.v : 0; return p.v < 1e-6 ? null : <g key={p.id} data-part={p.id} data-mj={p.v}><rect x={x} y={BY(base + p.v)} width={74} height={BY(base) - BY(base + p.v)} fill={p.c} stroke={PAPER} />
      {BY(0) - BY(p.v) > 13 && <T x={x + 37} y={(BY(base) + BY(base + p.v)) / 2 + 4} fill={PAPER} bold>{f(p.v)}</T>}{BY(0) - BY(p.v) <= 13 && <T x={x + 80} y={(BY(base) + BY(base + p.v)) / 2 + 4} anchor="start">{f(p.v)}</T>}</g>; })}</g>);
  return (
    <Frame id="hydrogen" caption={`Hexane from glucose with ${g(n)} mol of hydrogen bought per mole of glucose.  First plot: carbon of the sugar that ends in hexane.  Second plot: heating value that goes in and that comes out, for one kilogram of sugar; what is not in the hexane is heat.`}
      mark={<Key items={[{ color: FLOW, name: "sugar" }, { color: WORK, name: "hydrogen bought" }, { color: HEAT, name: "hexane" }, { color: REJECT, name: "heat released" }]} />}>
      <Panels>
        <svg viewBox="0 0 300 268" style={wide(420)} role="img" aria-label="Carbon yield against the hydrogen bought">
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6, 7]} yt={[0, 20, 40, 60, 80, 100]} xname="hydrogen, mol per mol of glucose" yname="carbon yield, %" />
          <line x1={X(0)} y1={Y(100 * blend(0).carbon)} x2={X(7)} y2={Y(100 * full.carbon)} stroke={HEAT} strokeWidth={2.4} />
          <circle cx={X(n)} cy={Y(100 * b.carbon)} r={6.5} fill={HEAT} stroke={INK} strokeWidth={1.6} /><L x={X(n) + (n > 4 ? -4 : 6)} y={Y(100 * b.carbon) + 22} anchor={n > 4 ? "end" : "start"}>{pct(b.carbon, 0)} %</L>
        </svg>
        <svg viewBox="0 0 300 268" style={wide(420)} role="img" aria-label="Heating value in and out per kilogram of sugar">
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={BY} xt={[]} yt={[0, 5, 10, 15, 20, 25, 30]} yname="MJ per kg of sugar" />
          {stack(70, inn)}{stack(184, out)}<T x={107} y={243}>in</T><T x={221} y={243}>out</T>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 7. the equilibrium of the atoms -------------------------------------------------------------------------------------

export const GASES: readonly { id: Gas; label: string; color: string; dash?: string }[] = [
  { id: "H2", label: "hydrogen", color: COLD }, { id: "CH4", label: "methane", color: HEAT }, { id: "CO", label: "CO", color: WORK }, { id: "CO2", label: "CO₂", color: FLOW }, { id: "C", label: "solid carbon", color: INK, dash: "7 4" }];

export function EquilibriumFigure({ water, carbon }: { water: number; carbon: boolean }): JSX.Element {
  const rows = map(water, carbon), X = scale(400, 1400, 40, 416), Y = scale(0, 13, 300, 34);
  return (
    <Frame id="equilibrium" caption={`The atoms of one glucose with ${water} molecules of water at equilibrium, 1 bar, solid carbon ${carbon ? "allowed" : "not allowed"}.  Amounts in moles per mole of glucose.  Dashed: 12 mol, all the electrons in hydrogen.`}
      mark={<Key items={GASES.filter((q) => carbon || q.id !== "C").map((q) => ({ color: q.color, name: q.label }))} />}>
      <svg viewBox="0 0 430 340" style={wide(620)} role="img" aria-label="Equilibrium amounts of hydrogen, methane, CO, CO₂ and solid carbon against temperature" data-water={water} data-carbon={String(carbon)}>
        <Axes x0={40} x1={416} y0={300} y1={34} X={X} Y={Y} xt={[400, 600, 800, 1000, 1200, 1400]} yt={[0, 2, 4, 6, 8, 10, 12]} xname="temperature, K" yname="mol per mol of glucose" />
        <line x1={40} x2={416} y1={Y(12)} y2={Y(12)} stroke={COLD} strokeDasharray="5 4" />
        {GASES.filter((q) => carbon || q.id !== "C").map((q) => <path key={q.id} data-gas={q.id} d={line(rows.map((r): Pt => [X(r.t), Y(r[q.id])]))} fill="none" stroke={q.color} strokeWidth={2.6} strokeDasharray={q.dash} />)}
      </svg>
    </Frame>
  );
}

// ---- 8. the plane again, by the quality of the data ----------------------------------------------------------------------------

export function DataFigure(): JSX.Element {
  const label: Readonly<Record<string, readonly [number, number, Anchor]>> = {
    glucose: [10, -4, "start"], CH4: [10, 4, "start"], ethanol: [10, 4, "start"], methylOleate: [10, 3, "start"], graphite: [10, -4, "start"], furfural: [10, 9, "start"], succinicAcid: [10, 5, "start"],
    cellulose: [10, 3, "start"], hydroxymethylfurfural: [10, 6, "start"], levulinicAcid: [0, 19, "middle"], ligninUnit: [-9, 4, "end"], sorbitol: [10, 3, "start"], formicAcid: [8, -11, "end"], nHexane: [9, 5, "start"],
    glycerol: [10, 0, "start"], methanol: [10, 4, "start"], nButanol: [10, 0, "start"], CO: [6, -9, "start"] };
  const solid = KNOWN.filter((s) => s.basis !== "estimate");
  return (
    <Frame id="data" caption="The same map by the quality of the heat of formation.  Circles: measured or tabulated.  Square: estimated from the groups of the molecule.  Rings: formula only.  Triolein, a fat, is the ring beside the square; xylose falls on the point of glucose.">
      <svg viewBox="0 0 430 412" style={wide(640)} role="img" aria-label="Hydrogen per carbon against oxygen per carbon, marked by the quality of the heat of formation">
        {planeAxes}
        {RINGS.filter((id) => id !== "xylose").map((id) => <circle key={id} data-class="formula" cx={at(id)[0]} cy={at(id)[1]} r={5} fill={PAPER} stroke={LOSS} strokeWidth={2} />)}
        {solid.map((s) => <circle key={s.id} data-class="heat" cx={at(s.id)[0]} cy={at(s.id)[1]} r={4.6} fill={FLOW} stroke={PAPER} />)}
        <rect data-class="estimate" x={at("methylOleate")[0] - 5} y={at("methylOleate")[1] - 5} width={10} height={10} fill={HEAT} stroke={PAPER} />
        {Object.entries(label).map(([id, [dx, dy, a]]) => <L key={id} x={at(id)[0] + dx} y={at(id)[1] + dy} anchor={a}>{id === "graphite" ? "carbon" : id === "glucose" ? "glucose, xylose" : name(id)}</L>)}
      </svg>
    </Frame>
  );
}

export const FIGURE_IDS = ["oxygen", "exits", "electrons", "yields", "ceiling", "hydrogen", "equilibrium", "data"] as const;
