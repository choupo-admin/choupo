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
  heatOfReactionFigures -- the drawings of the chapter `heat-of-reaction`
  (BACKLOG C288), plain SVG on the shared marks.  Each length is a quantity of
  heatOfReactionFacts.ts.
\*---------------------------------------------------------------------------*/

import {
  BATCH, COLD as WARMED, DECLARED, DUTY, ESTER, ESTER_SPREAD, EXTENT, FAIL, FAILURE, GAS, GLYCOL, HYDRATION, HYDRATION_SPREAD, LIQ, RATE_LAW, SHIFTED, STATED, T25, TEMPS,
  corrected, f, heat, heatsOf,
} from "./heatOfReactionFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;

// ---- 1. four heats on one axis -----------------------------------------------------------------------------

export function RoutesFigure(): JSX.Element {
  const X = scale(-20, 2, 14, 366), rows = [
    { name: "tables, every substance a gas", v: GAS, c: REJECT }, { name: "slope of the equilibrium constant", v: STATED, c: COLD },
    { name: "tables, every substance a liquid", v: LIQ, c: HEAT }, { name: "rate law, forward less reverse", v: RATE_LAW.heat, c: WORK },
  ];
  return (
    <Frame id="four-heats" caption="Four values for the heat of one reaction, methanol + acetic acid → methyl acetate + water.  The shaded band is the uncertainty of the liquid value, from Example 5; the last three all lie inside it, and so does zero.">
      <svg viewBox="0 0 380 226" style={wide(560)} role="img" aria-label="Four bars from zero to the left, one for each route to the heat of the esterification, with the uncertainty band of the liquid value">
        <rect x={X(LIQ - ESTER_SPREAD)} width={X(LIQ + ESTER_SPREAD) - X(LIQ - ESTER_SPREAD)} y={8} height={178} fill={HEAT} opacity={0.14} />
        {rows.map((r, i) => (
          <g key={r.name} data-route={r.name}>
            <rect x={X(r.v)} width={X(0) - X(r.v)} y={28 + i * 42} height={15} fill={r.c} />
            <L x={X(0)} y={22 + i * 42} anchor="end">{r.name}</L><L x={X(r.v) - 5} y={40 + i * 42} anchor="end" bold>{f(r.v, 2)}</L>
          </g>
        ))}
        <line x1={X(0)} x2={X(0)} y1={8} y2={186} stroke={INK} />
        {[-20, -15, -10, -5, 0].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={186} y2={190} stroke={INK} /><T x={X(v)} y={202}>{f(v, 0)}</T></g>)}
        <line x1={X(-20)} x2={X(2)} y1={186} y2={186} stroke={INK} /><T x={366} y={219} anchor="end" fill={DIM}>heat of reaction, kJ/mol</T>
      </svg>
    </Frame>
  );
}

// ---- 2. down to the elements and up again --------------------------------------------------------------------

export function LadderFigure(): JSX.Element {
  const Y = scale(0, -480, 34, 262), a = GLYCOL[0].s.liquid, w = GLYCOL[1].s.liquid, p = GLYCOL[2].s.liquid, re = a + w;
  return (
    <Frame id="ladder" caption="Enthalpies at 298.15 K, to scale, for ethylene oxide + water → ethylene glycol, all liquid.  The two roads from the elements end at different heights, and the gap between them is the heat of reaction.">
      <svg viewBox="0 0 380 290" style={wide(520)} role="img" aria-label="Level diagram: the elements at zero, the reactants below them, the product lowest">
        <T x={8} y={14} anchor="start" fill={DIM}>enthalpy, kJ/mol</T>
        <line x1={30} x2={350} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={2} /><T x={190} y={Y(0) - 7}>graphite, hydrogen, oxygen: 0</T>
        <Thin from={[80, Y(0)]} to={[80, Y(a)]} color={REJECT} width={2} /><L x={90} y={Y(a / 2) + 4}>ethylene oxide, {f(a, 1)}</L>
        <Thin from={[80, Y(a)]} to={[80, Y(re)]} color={COLD} width={2} /><L x={90} y={Y(a + w / 2) + 4}>water, {f(w, 1)}</L>
        <line x1={30} x2={236} y1={Y(re)} y2={Y(re)} stroke={INK} strokeWidth={2} /><T x={30} y={Y(re) + 15} anchor="start">reactants, {f(re, 1)}</T>
        <Thin from={[322, Y(0)]} to={[322, Y(p)]} color={FLOW} width={2} /><L x={314} y={Y(-180)} anchor="end">ethylene</L><L x={314} y={Y(-180) + 14} anchor="end">glycol, {f(p, 1)}</L>
        <line x1={196} x2={350} y1={Y(p)} y2={Y(p)} stroke={INK} strokeWidth={2} /><T x={350} y={Y(p) + 15} anchor="end">product</T>
        <Thin from={[216, Y(re)]} to={[216, Y(p)]} color={HEAT} width={3} /><L x={226} y={Y((re + p) / 2) + 4} fill={HEAT} bold>{f(p - re, 1)}</L>
      </svg>
    </Frame>
  );
}

// ---- 3. each substance goes down by its heat of vaporization ---------------------------------------------------

export function PhaseFigure(): JSX.Element {
  const X = scale(0, 60, 104, 344), sum = ESTER.reduce((a, x) => a + x.nu * x.s.latent, 0);
  return (
    <Frame id="gas-liquid" caption="Enthalpy that each substance loses on going from a gas of single molecules to a liquid, at 298.15 K.  The reactants lose more than the products, so the liquids have less left to give off when they react.">
      <svg viewBox="0 0 380 218" style={wide(560)} role="img" aria-label="Four bars: heat of vaporization of methanol, acetic acid, methyl acetate and water, with the sums of reactants and products">
        {ESTER.map((x, i) => (
          <g key={x.s.species} data-species={x.s.species}>
            <T x={98} y={29 + i * 32} anchor="end">{x.s.name}</T>
            <rect x={X(0)} width={X(x.s.latent) - X(0)} y={16 + i * 32} height={18} fill={x.nu < 0 ? COLD : FLOW} />
            <T x={X(x.s.latent) + 5} y={29 + i * 32} anchor="start" bold>{f(x.s.latent, 1)}</T>
          </g>
        ))}
        <line x1={X(0)} x2={X(0)} y1={8} y2={146} stroke={INK} /><line x1={X(0)} x2={X(60)} y1={146} y2={146} stroke={INK} />
        {[0, 20, 40, 60].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={146} y2={150} stroke={INK} /><T x={X(v)} y={162}>{v}</T></g>)}
        <T x={X(60)} y={178} anchor="end" fill={DIM}>gas less liquid, kJ/mol</T>
        <T x={190} y={204}>products less reactants: {f(sum, 1)} kJ/mol</T>
      </svg>
      <Key items={[{ color: COLD, name: "reactants" }, { color: FLOW, name: "products" }]} />
    </Frame>
  );
}

// ---- 4. the line with temperature, and the band of its level ------------------------------------------------------

export function TemperatureFigure(): JSX.Element {
  const X = scale(290, 360, 48, 344), Y = scale(-12, 4, 232, 26), p = heatsOf("liquid", "methylAcetate").map((v, i): Pt => [X(TEMPS[i]!), Y(v)]), last = p[p.length - 1]!;
  const band = (s: number): Pt[] => heatsOf("liquid", "methylAcetate").map((v, i): Pt => [X(TEMPS[i]!), Y(v + s * ESTER_SPREAD)]);
  return (
    <Frame id="temperature" caption="Heat of the esterification in the liquid, from the enthalpies of formation, against the temperature of the reactor.  The band is the uncertainty of the level.  Over 55 K the line climbs by about one fifth of the half width of its band.">
      <svg viewBox="0 0 380 276" style={wide(520)} role="img" aria-label="Heat of reaction between 298 and 353 K, almost flat, inside a wide band of uncertainty that reaches zero">
        <path d={`${line(band(1))}L${line(band(-1).reverse()).slice(1)}Z`} fill={HEAT} opacity={0.18} />
        <Axes x0={48} x1={344} y0={232} y1={26} X={X} Y={Y} xt={[300, 320, 340, 360]} yt={[-12, -8, -4, 0, 4]} xname="temperature, K" yname="heat of reaction, kJ/mol" />
        <line x1={48} x2={344} y1={Y(0)} y2={Y(0)} stroke={INK} strokeDasharray="5 4" />
        <path d={line(p)} fill="none" stroke={HEAT} strokeWidth={2.6} />
        <circle cx={p[0]![0]} cy={p[0]![1]} r={3.6} fill={HEAT} /><L x={p[0]![0] + 2} y={p[0]![1] + 18}>{f(LIQ, 2)} at {T25} K</L>
        <circle cx={last[0]} cy={last[1]} r={3.6} fill={HEAT} /><L x={last[0]} y={last[1] - 10} anchor="end">{f(heatsOf("liquid", "methylAcetate")[TEMPS.length - 1]!, 2)} at {TEMPS[TEMPS.length - 1]} K</L>
      </svg>
    </Frame>
  );
}

// ---- 5. two tall columns and the step between them ---------------------------------------------------------------

export function ColumnsFigure(): JSX.Element {
  const Y = scale(0, 800, 246, 22), side = (t: typeof ESTER | typeof GLYCOL, s: number): { name: string; h: number }[] => t.filter((x) => Math.sign(x.nu) === s).map((x) => ({ name: x.s.name, h: Math.abs(x.s.liquid) }));
  const col = (parts: { name: string; h: number }[], x: number, c: readonly string[]): React.ReactNode => {
    let at = 0;
    return parts.map((q, i) => { const y1 = Y(at); at += q.h; const y2 = Y(at); return (
      <g key={q.name}><rect x={x} y={y2} width={92} height={y1 - y2} fill={c[i]} opacity={0.75} stroke={PAPER} /><L x={x + 46} y={(y1 + y2) / 2 + 1} anchor="middle">{q.name}</L><L x={x + 46} y={(y1 + y2) / 2 + 14} anchor="middle">{f(q.h, 1)}</L></g>); });
  };
  const bars = [{ name: "esterification", v: LIQ, u: ESTER_SPREAD }, { name: "hydration", v: HYDRATION, u: HYDRATION_SPREAD }], V = scale(-100, 5, 246, 22);
  return (
    <Frame id="columns" caption="First drawing: enthalpies of formation of the esterification, sign reversed and to scale; the heat of reaction is the difference in height of the two columns, too thin to see well.  Second drawing: the heats of two reactions with their uncertainties.  For the esterification the error bar crosses zero.">
      <Panels>
        <svg viewBox="0 0 300 284" style={wide(400)} role="img" aria-label="Two stacked columns of almost equal height, reactants and products">
          <Axes x0={48} x1={290} y0={246} y1={22} X={(v) => v} Y={Y} xt={[]} yt={[0, 200, 400, 600, 800]} yname="minus enthalpy of formation, kJ/mol" />
          {col(side(ESTER, -1), 68, [COLD, REJECT])}{col(side(ESTER, 1), 180, [FLOW, COLD])}
          <T x={114} y={262}>reactants</T><T x={226} y={262}>products</T>
          <T x={170} y={279} bold>difference {f(-LIQ, 1)}</T>
        </svg>
        <svg viewBox="0 0 300 284" style={wide(400)} role="img" aria-label="Heats of the esterification and of the hydration with their error bars">
          <Axes x0={48} x1={290} y0={246} y1={22} X={(v) => v} Y={V} xt={[]} yt={[-100, -75, -50, -25, 0]} yname="heat of reaction, kJ/mol" />
          <line x1={48} x2={290} y1={V(0)} y2={V(0)} stroke={INK} />
          {bars.map((b, i) => { const x = 108 + i * 112; return (
            <g key={b.name} data-bar={b.name}><rect x={x - 26} width={52} y={V(0)} height={V(b.v) - V(0)} fill={HEAT} opacity={0.7} />
              <line x1={x} x2={x} y1={V(b.v - b.u)} y2={V(b.v + b.u)} stroke={LOSS} strokeWidth={2} />{[-1, 1].map((s) => <line key={s} x1={x - 7} x2={x + 7} y1={V(b.v + s * b.u)} y2={V(b.v + s * b.u)} stroke={LOSS} strokeWidth={2} />)}
              <T x={x} y={262}>{b.name}</T><T x={x} y={279} bold>{f(b.v, 1)} ± {f(b.u, 1)}</T></g>); })}
        </svg>
      </Panels>
    </Frame>
  );
}

export function ShiftFigure({ shift }: { shift: number }): JSX.Element {
  const X = scale(-5, 5, 48, 344), Y = scale(-12, 4, 226, 26), at = SHIFTED.find((r) => r.shift === shift)!;
  return (
    <Frame id="shift" caption={`Eleven runs of the engine, with the enthalpy of formation of one substance moved by the amount on the axis.  With an error of ${f(shift, 0)} kJ/mol the heat of reaction is ${f(at.dH, 2)} kJ/mol and the duty of the tank ${f(at.Q, 3)} kW.`}>
      <svg viewBox="0 0 380 270" style={wide(520)} role="img" aria-label="Heat of reaction against the error in the enthalpy of formation of methyl acetate, a straight line that crosses zero">
        <Axes x0={48} x1={344} y0={226} y1={26} X={X} Y={Y} xt={[-4, -2, 0, 2, 4]} yt={[-12, -8, -4, 0, 4]} xname="error in the enthalpy of formation, kJ/mol" yname="heat of reaction, kJ/mol" />
        <line x1={48} x2={344} y1={Y(0)} y2={Y(0)} stroke={INK} strokeDasharray="5 4" />
        <L x={52} y={Y(0) - 7} fill={COLD}>takes heat in</L><L x={340} y={Y(-10.6)} anchor="end" fill={HEAT}>gives heat off</L>
        <path d={line(SHIFTED.map((r): Pt => [X(r.shift), Y(r.dH)]))} fill="none" stroke={DIM} strokeWidth={1.4} />
        {SHIFTED.map((r) => <circle key={r.shift} cx={X(r.shift)} cy={Y(r.dH)} r={r.shift === shift ? 6 : 3} fill={r.shift === shift ? LOSS : HEAT} />)}
      </svg>
    </Frame>
  );
}

// ---- 6. the vessel at one temperature --------------------------------------------------------------------------------

export function CalorimeterFigure(): JSX.Element {
  const X = scale(0, 1200, 44, 300), Q = scale(0, 28, 226, 26), N = scale(0, 28 / -heat("liquid", "methylAcetate", 333.15), 226, 26), rows = BATCH.curve.filter((r) => r.t <= 1200);
  return (
    <Frame id="calorimeter" caption="First drawing: a stirred vessel whose jacket holds the liquid at 333.15 K.  Second drawing: the heat removed since the start (line) and the moles of ester made (dots) in the run, each on its own axis.  Heat follows moles at every instant, and their ratio is the heat of reaction.  Only the first 20 of the 60 minutes are drawn.">
      <Panels>
        <svg viewBox="0 0 300 262" style={wide(380)} role="img" aria-label="A stirred vessel with a jacket; an arrow of heat leaves the liquid for the jacket and is measured there">
          <path d="M74 60V190Q74 222 106 222H174Q206 222 206 190V60" fill="none" stroke={COLD} strokeWidth={12} opacity={0.35} />
          <path d="M84 50V188Q84 212 108 212H172Q196 212 196 188V50" fill="none" stroke={INK} strokeWidth={2} />
          <path d="M85 92H195V188Q195 211 172 211H108Q85 211 85 188Z" fill={HEAT} opacity={0.22} />
          <line x1={140} x2={140} y1={26} y2={180} stroke={INK} strokeWidth={2} /><line x1={118} x2={162} y1={180} y2={180} stroke={INK} strokeWidth={4} />
          <T x={140} y={18}>stirrer</T><L x={140} y={122} anchor="middle">333.15 K</L><L x={140} y={152} anchor="middle">reacting liquid</L>
          <Thin from={[180, 140]} to={[250, 140]} color={HEAT} width={3} /><T x={256} y={134} anchor="start" bold>Q</T><T x={222} y={164} anchor="start">heat,</T><T x={222} y={178} anchor="start">measured</T>
          <Thin from={[14, 206]} to={[66, 206]} color={COLD} width={2} /><T x={8} y={196} anchor="start">coolant</T>
          <T x={140} y={246} fill={DIM}>jacket</T>
        </svg>
        <svg viewBox="0 0 344 262" style={wide(440)} role="img" aria-label="Heat removed and moles of ester made against time, the two on top of each other">
          <Axes x0={44} x1={300} y0={226} y1={26} X={X} Y={Q} xt={[0, 300, 600, 900, 1200]} yt={[0, 5, 10, 15, 20, 25]} xname="time, s" yname="heat removed, kJ" />
          <line x1={300} x2={300} y1={226} y2={26} stroke={INK} />{[0, 2, 4, 6].map((v) => <g key={v}><line x1={300} x2={304} y1={N(v)} y2={N(v)} stroke={INK} /><T x={308} y={N(v) + 4} anchor="start">{v}</T></g>)}
          <T x={340} y={17} anchor="end" fill={DIM}>ester, mol</T>
          <path d={line(rows.map((r): Pt => [X(r.t), Q(r.heat)]))} fill="none" stroke={HEAT} strokeWidth={2.6} />
          {rows.map((r) => <circle key={r.t} cx={X(r.t)} cy={N(r.moles)} r={3} fill={FLOW} />)}
        </svg>
      </Panels>
      <Key items={[{ color: HEAT, name: "heat removed" }, { color: FLOW, name: "ester made" }]} />
    </Frame>
  );
}

// ---- 7. two reactors ----------------------------------------------------------------------------------------------------

export function ReactorsFigure(): JSX.Element {
  const a = BATCH.adiabatic, tank = (x: number, c: string): JSX.Element => <g><rect x={x} y={54} width={96} height={104} rx={8} fill={c} opacity={0.2} /><rect x={x} y={40} width={96} height={118} rx={8} fill="none" stroke={INK} strokeWidth={2} />
    <line x1={x + 48} x2={x + 48} y1={24} y2={132} stroke={INK} strokeWidth={2} /><line x1={x + 30} x2={x + 66} y1={132} y2={132} stroke={INK} strokeWidth={4} /></g>;
  return (
    <Frame id="two-reactors" caption="The heat of reaction leaves through the wall, or it stays and warms the liquid.  First drawing: a flow reactor held at 333.15 K.  Second drawing: a batch with insulated walls.">
      <Panels>
        <svg viewBox="0 0 320 212" style={wide(400)} role="img" aria-label="A stirred tank at constant temperature with feed, product and heat leaving">
          {tank(104, HEAT)}<Thin from={[20, 74]} to={[104, 74]} color={FLOW} width={2.4} /><T x={18} y={64} anchor="start">feed</T><Thin from={[200, 140]} to={[296, 140]} color={FLOW} width={2.4} /><T x={300} y={130} anchor="end">product</T>
          <L x={152} y={96} anchor="middle">333.15 K</L>
          <Thin from={[152, 150]} to={[152, 188]} color={HEAT} width={3} /><T x={164} y={182} anchor="start" bold>{f(-DUTY, 3)} kW</T><T x={160} y={206}>{f(EXTENT, 4)} mol react each second</T>
        </svg>
        <svg viewBox="0 0 320 212" style={wide(400)} role="img" aria-label="An insulated batch whose temperature rises by two and a half kelvin">
          <rect x={102} y={36} width={116} height={132} rx={10} fill="none" stroke={DIM} strokeWidth={6} strokeDasharray="3 4" />{tank(112, HEAT)}
          <L x={160} y={84} anchor="middle">{f(a.T0, 1)} K</L><Thin from={[176, 90]} to={[176, 108]} color={HEAT} /><L x={160} y={120} anchor="middle" bold>{f(a.T, 1)} K</L>
          <T x={228} y={70} anchor="start">insulated:</T><T x={228} y={84} anchor="start">no heat leaves</T>
          <T x={160} y={190}>{f(a.moles, 2)} mol react and release {f(WARMED.released, 2)} kJ</T>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 8. the reported duty and the corrected one ---------------------------------------------------------------------------

export function DeclaredFigure({ value }: { value: number }): JSX.Element {
  const X = scale(-9, -3, 48, 344), Y = scale(0, 0.6, 226, 26), at = DECLARED.find((r) => r.declared === value)!;
  return (
    <Frame id="declared" caption={`Cooling of the tank against the heat that is declared.  Gray: the duty that the engine reports, the same in all five runs.  Orange: the duty corrected on this page.  For ${f(value, 0)} kJ/mol it is ${f(-corrected(at.difference), 3)} kW.`}>
      <svg viewBox="0 0 380 270" style={wide(520)} role="img" aria-label="Reported duty as a horizontal line and corrected duty as a sloping line against the declared heat">
        <Axes x0={48} x1={344} y0={226} y1={26} X={X} Y={Y} xt={[-8, -7, -6, -5, -4]} yt={[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]} xname="declared heat of reaction at 298.15 K, kJ/mol" yname="heat to remove, kW" />
        <path d={line(DECLARED.map((r): Pt => [X(r.declared), Y(-r.Q)]))} fill="none" stroke={REJECT} strokeWidth={2.4} />
        <path d={line(DECLARED.map((r): Pt => [X(r.declared), Y(-corrected(r.difference))]))} fill="none" stroke={HEAT} strokeWidth={2.4} />
        <line x1={X(value)} x2={X(value)} y1={Y(-at.Q)} y2={Y(-corrected(at.difference))} stroke={LOSS} strokeWidth={2.4} />
        {DECLARED.map((r) => <g key={r.declared}><circle cx={X(r.declared)} cy={Y(-r.Q)} r={3} fill={REJECT} /><circle cx={X(r.declared)} cy={Y(-corrected(r.difference))} r={r.declared === value ? 6 : 3} fill={r.declared === value ? LOSS : HEAT} /></g>)}
        <L x={X(-8)} y={Y(-DUTY) + 17}>reported by the engine</L><L x={X(-7.1)} y={Y(0.47)}>corrected by hand</L>
      </svg>
    </Frame>
  );
}

// ---- 9. the failure against the boiling point -------------------------------------------------------------------------------

export function FailureFigure(): JSX.Element {
  const X = scale(-20, 20, 52, 344), Y = scale(360, 390, 232, 26), over = 100 * (FAIL.limit - 1);
  return (
    <Frame id="failure" caption={`Final temperature of a batch that loses its cooling after ten minutes, in nine runs with the heat of reaction moved by up to 20 %.  The dashed line is the boiling point of the liquid when the cooling fails.  A heat ${f(over, 1)} % larger than believed is enough to reach it.`}>
      <svg viewBox="0 0 380 276" style={wide(520)} role="img" aria-label="Final temperature against the error in the heat of reaction, a rising line that crosses the boiling point just right of zero">
        <rect x={52} y={26} width={292} height={Y(FAILURE.boiling) - 26} fill={LOSS} opacity={0.1} />
        <Axes x0={52} x1={344} y0={232} y1={26} X={X} Y={Y} xt={[-20, -10, 0, 10, 20]} yt={[360, 370, 380, 390]} xname="error in the heat of reaction, %" yname="final temperature, K" />
        <line x1={52} x2={344} y1={Y(FAILURE.boiling)} y2={Y(FAILURE.boiling)} stroke={LOSS} strokeWidth={2} strokeDasharray="6 4" /><L x={58} y={Y(FAILURE.boiling) - 7} fill={LOSS}>boiling point, {f(FAILURE.boiling, 1)} K</L>
        <path d={line(FAILURE.rows.map((r): Pt => [X(100 * (r.factor - 1)), Y(r.T)]))} fill="none" stroke={HEAT} strokeWidth={2.4} />
        {FAILURE.rows.map((r) => <circle key={r.factor} cx={X(100 * (r.factor - 1))} cy={Y(r.T)} r={r.factor === 1 ? 5 : 3} fill={HEAT} />)}
        <L x={X(1.5)} y={Y(FAIL.base.T) + 18}>computed: {f(FAIL.base.T, 1)} K</L>
      </svg>
    </Frame>
  );
}

export const FIGURE_IDS = ["four-heats", "ladder", "gas-liquid", "temperature", "columns", "shift", "calorimeter", "two-reactors", "declared", "failure"] as const;
