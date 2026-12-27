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
/*---------------------------------------------------------------------------*\
  UfOptimalControlFigures -- the drawings of the chapter `uf-optimal-control`
  (BACKLOG C1009), plain SVG on the shared marks.  Every dot and every length is
  a row of ufOptimalControlFacts.ts; the straight lines of the fits are drawn
  from their two fitted numbers.
\*---------------------------------------------------------------------------*/

import {
  AFTERNOON, BENCH, DESIGNS, ENDS, FIRST, FITS, GEL_OVER_E, GRID, LAST_BY_HAND, LAW, MODELS, TASK, f, front, k, law, least, lmh, plateauByHand, recipe,
  type DesignId, type EndId,
} from "./ufOptimalControlFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, T, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * Math.log(v / d0) / Math.log(d1 / d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
/** A concentration of the grid as it is named in the text and in the select: whole, or with one decimal for c_g/e. */
export const nameOf = (at: number): string => (Number.isInteger(at) ? String(at) : f(at, 1));

export const FIGURE_IDS = ["routes", "pressure", "fits", "product", "times", "promise", "front", "afternoon"] as const;

// ---- 1. three routes on one map ----------------------------------------------------------------------

export function RoutesFigure(): JSX.Element {
  const X = logScale(4, 260, 52, 410), Y = logScale(12, 1500, 246, 26), mid = recipe("thenConc", GEL_OVER_E), end = recipe("thenConc", 200), s0 = TASK.salt0, C0 = TASK.C0;
  const routes = [
    { id: "first", c: HEAT, p: [[C0, s0], [C0, TASK.saltEnd], [TASK.final, TASK.saltEnd]], n: "wash first", v: `${f(FIRST.t, 1)} h, ${k(FIRST.water, 4)} L`, at: [X(C0) + 8, Y(95)] },
    { id: "middle", c: FLOW, p: [[C0, s0], [mid.at, s0], [mid.at, TASK.saltEnd], [TASK.final, TASK.saltEnd]], n: "wash in between", v: `${f(mid.t, 1)} h, ${f(mid.water, 0)} L`, at: [X(mid.at) - 8, Y(95)] },
    { id: "late", c: COLD, p: [[C0, s0], [TASK.final, s0], [TASK.final, TASK.saltEnd]], n: "wash last", v: `${f(end.t, 1)} h, ${f(end.water, 0)} L`, at: [X(TASK.final) + 9, Y(330)] },
  ] as const, off = [3, 0, -3];
  return (
    <Frame id="routes" caption={`One batch, drawn as a point that moves: polymer to the right, salt upward, both on logarithmic axes.  Concentrating moves it to the right and washing moves it down.  All three routes begin at ${f(C0, 0)} g/L of polymer and end at the same product.  Beside each route: its time and its wash water, from the runs.`}>
      <svg viewBox="0 0 490 290" style={wide(690)} role="img" aria-label="Three routes from the feed to the product on a map of salt concentration against polymer concentration">
        <line x1={52} x2={410} y1={246} y2={246} stroke={INK} /><line x1={52} x2={52} y1={246} y2={26} stroke={INK} />
        {[5, 10, 20, 50, 100, 200].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={246} y2={26} stroke={DIM} strokeOpacity={0.22} /><T x={X(v)} y={262}>{v}</T></g>)}
        {[20, 50, 100, 200, 500, 1000].map((v) => <g key={v}><line x1={52} x2={410} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.22} /><T x={47} y={Y(v) + 4} anchor="end">{k(v, 4)}</T></g>)}
        <T x={24} y={16} anchor="start" fill={DIM}>salt, mg/L</T><T x={410} y={278} anchor="end" fill={DIM}>polymer, g/L</T>
        {routes.map((r, i) => <path key={r.id} data-route={r.id} d={line(r.p.map(([a, b]): Pt => [X(a), Y(b) + off[i]!]))} fill="none" stroke={r.c} strokeWidth={2.6} />)}
        <circle cx={X(C0)} cy={Y(s0)} r={6} fill={INK} /><circle cx={X(TASK.final)} cy={Y(TASK.saltEnd)} r={6} fill={INK} />
        <L x={X(C0) + 10} y={Y(s0) + 20} bold>feed</L><L x={X(TASK.final) + 10} y={Y(TASK.saltEnd) + 4} bold>product</L>
        {routes.map((r) => <g key={r.n}><L x={r.at[0]} y={r.at[1]} fill={r.c} bold anchor={r.id === "middle" ? "end" : "start"}>{r.n}</L><L x={r.at[0]} y={r.at[1] + 15} anchor={r.id === "middle" ? "end" : "start"}>{r.v}</L></g>)}
      </svg>
    </Frame>
  );
}

// ---- 2. flux against pressure ---------------------------------------------------------------------------

const SOLUTIONS = [{ id: "water", c: COLD, name: "water" }, { id: "c5", c: FLOW, name: "5 g/L" }, { id: "c20", c: WORK, name: "20 g/L" }, { id: "c80", c: HEAT, name: "80 g/L" }] as const;

export function PressureFigure(): JSX.Element {
  const X = scale(0, 6, 46, 410), Y = scale(0, 80, 246, 28);
  return (
    <Frame id="pressure" caption={`Flux through the bench membrane against the pressure across it, for water and for three polymer solutions.  Dots: ${BENCH.length} runs of the bench case; the straight pieces join them.  Water keeps climbing and leaves the plot.  Each solution leaves the water line at its own pressure and then stays flat.`}>
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Flux against transmembrane pressure for water and polymer solutions of 5, 20 and 80 grams per liter">
        <Axes x0={46} x1={410} y0={246} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[0, 20, 40, 60, 80]} xname="pressure across the membrane, bar" yname="flux, L/(m² h)" />
        {SOLUTIONS.map((s) => { const p = [[0, 0] as Pt, ...BENCH.map((r): Pt => [r.tmp, r[s.id]])].filter(([, j]) => j <= 80); return (
          <g key={s.id} data-solution={s.id}><path d={line(p.map(([a, b]): Pt => [X(a), Y(b)]))} fill="none" stroke={s.c} strokeWidth={2.2} />{p.slice(1).map(([a, b]) => <circle key={a} cx={X(a)} cy={Y(b)} r={3.6} fill={s.c} stroke={PAPER} />)}</g>); })}
        {SOLUTIONS.slice(1).map((s) => <L key={s.id} x={X(6)} y={Y(BENCH[BENCH.length - 1]![s.id]) - 9} anchor="end" fill={s.c} bold>{s.name}</L>)}<L x={X(2.75)} y={Y(75)} anchor="end" fill={COLD} bold>water</L>
      </svg>
    </Frame>
  );
}

// ---- 3. two designs, two fits -----------------------------------------------------------------------------

export function FitsFigure(): JSX.Element {
  const X = logScale(4, 460, 40, 290), Y = scale(0, 60, 226, 28);
  const panel = (d: DesignId, name: string): JSX.Element => {
    const q = FITS[d], seg = (kk: number, cg: number): string => line([[X(4), Y(plateauByHand(4, kk, cg))], [X(cg), Y(0)]]);
    return (
      <svg viewBox="0 0 300 276" style={wide(430)} role="img" aria-label={`Flux against polymer concentration on a logarithmic axis with the fitted line, ${name}`} data-design={d}>
        <rect x={X(q.cMin)} y={28} width={X(q.cMax) - X(q.cMin)} height={198} fill={COLD} opacity={0.1} />
        <Axes x0={40} x1={290} y0={226} y1={28} X={X} Y={Y} xt={[5, 10, 20, 40, 100, 300]} yt={[0, 20, 40, 60]} xname="polymer, g/L" yname="flux, L/(m² h)" />
        {ENDS[d].map((e) => <path key={e.cg} d={seg(lmh(e.k), e.cg)} fill="none" stroke={DIM} strokeWidth={1.4} strokeDasharray="5 3" />)}
        <path d={seg(lmh(q.k), q.cg)} fill="none" stroke={FLOW} strokeWidth={2.4} />
        {DESIGNS[d].map((r) => <circle key={`${r.C}-${r.tmp}`} data-reading={r.J} cx={X(r.C)} cy={Y(r.J)} r={3.4} fill={COLD} stroke={PAPER} />)}
        <line x1={X(q.cg - q.cg_ci)} x2={X(q.cg + q.cg_ci)} y1={226} y2={226} stroke={LOSS} strokeWidth={6} opacity={0.75} />
        <L x={286} y={44} anchor="end" bold>{name}</L><L x={286} y={60} anchor="end" fill={LOSS}>c<tspan fontSize={8} dy={3}>g</tspan><tspan dy={-3} stroke="none"> = {f(q.cg, 0)} ± {f(q.cg_ci, 0)} g/L</tspan></L><L x={X(q.cMin) + 4} y={218}>measured here</L>
      </svg>
    );
  };
  return (
    <Frame id="fits" caption="The two sets of synthetic readings with their fitted lines (green), against the polymer concentration on a logarithmic axis.  Shaded: where there are readings.  Red bar on the axis: the interval of the concentration at which the flux would be zero.  Dashed: the lines that go through the same readings when that concentration is held at either end of its interval.">
      <Panels>{panel("A", "up to 40 g/L")}{panel("B", "up to 150 g/L")}</Panels>
    </Frame>
  );
}

// ---- 4. flux and product of concentration and flux ------------------------------------------------------------

export function ProductFigure({ tmp }: { tmp: number }): JSX.Element {
  const X = scale(0, 230, 46, 288), Yj = scale(0, 60, 226, 28), Yp = scale(0, 1500, 226, 28), at = law(tmp), color = (t: number): string => (t === tmp ? FLOW : DIM);
  const curves = (Y: (v: number) => number, col: 1 | 2): JSX.Element[] => [...LAW].sort((a) => (a.tmp === tmp ? 1 : -1)).map((r) => <path key={r.tmp} data-law={r.tmp} d={line(r.rows.map((p): Pt => [X(p[0]), Y(p[col])]))} fill="none" stroke={color(r.tmp)} strokeWidth={r.tmp === tmp ? 2.6 : 1.3} strokeOpacity={r.tmp === tmp ? 1 : 0.6} />);
  const xt = [0, 50, 100, 150, 200];
  return (
    <Frame id="product" caption={`One concentration run at each pressure, from ${f(TASK.C0, 0)} to 230 g/L.  First plot: the flux falls as the polymer gets stronger.  Second plot: the concentration times the flux rises, passes a summit and falls.  Thick: ${tmp} bar; thin: the other two pressures.  Dashed: the gel concentration divided by e.  The dot is the summit found by the unit.`}>
      <Panels>
        <svg viewBox="0 0 300 276" style={wide(430)} role="img" aria-label="Flux against polymer concentration at three pressures"><Axes x0={46} x1={288} y0={226} y1={28} X={X} Y={Yj} xt={xt} yt={[0, 20, 40, 60]} xname="polymer, g/L" yname="flux, L/(m² h)" />{curves(Yj, 1)}</svg>
        <svg viewBox="0 0 300 276" style={wide(430)} role="img" aria-label="Concentration times flux against polymer concentration at three pressures">
          <Axes x0={46} x1={288} y0={226} y1={28} X={X} Y={Yp} xt={xt} yt={[0, 500, 1000, 1500]} xname="polymer, g/L" yname="concentration × flux, g/(m² h)" />
          <line x1={X(GEL_OVER_E)} x2={X(GEL_OVER_E)} y1={226} y2={34} stroke={INK} strokeDasharray="5 4" />{curves(Yp, 2)}
          <circle data-summit={at.best} cx={X(at.best)} cy={Yp(at.max)} r={5.5} fill={FLOW} stroke={PAPER} strokeWidth={1.5} /><L x={X(GEL_OVER_E) - 5} y={214} anchor="end">c<tspan fontSize={8} dy={3}>g</tspan><tspan dy={-3} stroke="none">/e = {f(GEL_OVER_E, 1)}</tspan></L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 5. time against the switch -----------------------------------------------------------------------------------

const PARTS = [{ id: "t1", c: COLD, name: "concentrate" }, { id: "t2", c: FLOW, name: "wash" }, { id: "t3", c: WORK, name: "concentrate again" }] as const;

export function TimesFigure({ end, at }: { end: EndId; at: number }): JSX.Element {
  const rows = GRID[end], X = scale(20, 200, 46, 288), Y = scale(0, 12, 226, 28), Yz = scale(7.8, 9.6, 226, 28), r = recipe(end, at);
  const top = (q: (typeof rows)[number], i: number): number => PARTS.slice(0, i + 1).reduce((s, p) => s + q[p.id], 0);
  const area = (i: number): string => `${line(rows.map((q): Pt => [X(q.at), Y(top(q, i))]))}${rows.slice().reverse().map((q) => `L${X(q.at).toFixed(1)},${Y(i ? top(q, i - 1) : 0).toFixed(1)}`).join("")}Z`;
  const both: readonly { id: EndId; n: string }[] = [{ id: "thenConc", n: "then to 200 g/L" }, { id: "last", n: "the wash is last" }], xt = [20, 50, 100, 150, 200];
  return (
    <Frame id="times" caption={`Time of the batch against the concentration at which the wash begins, ${rows.length} runs for each recipe.  First plot: its parts, for the recipe chosen.  Second plot: the total alone on a stretched axis, for both recipes; the filled dots are the least rows, and the ring is the row chosen.  Dashed: the gel concentration over e, printed by the unit, and the hand formula for a wash that comes last.`}>
      <Panels>
        <svg viewBox="0 0 300 276" style={wide(430)} role="img" aria-label="Hours of concentration and washing stacked against the switch concentration">
          {PARTS.map((p, i) => <path key={p.id} d={area(i)} fill={p.c} fillOpacity={0.55} />)}
          <Axes x0={46} x1={288} y0={226} y1={28} X={X} Y={Y} xt={xt} yt={[0, 2, 4, 6, 8, 10, 12]} xname="wash begins at, g/L" yname="time, h" />
          <line x1={X(at)} x2={X(at)} y1={226} y2={Y(r.t)} stroke={INK} strokeWidth={2} /><circle cx={X(at)} cy={Y(r.t)} r={4.5} fill={INK} data-total={r.t} />
        </svg>
        <svg viewBox="0 0 300 276" style={wide(430)} role="img" aria-label="Total time against the switch concentration for the two recipes, enlarged">
          <Axes x0={46} x1={288} y0={226} y1={28} X={X} Y={Yz} xt={xt} yt={[8, 8.5, 9, 9.5]} xname="wash begins at, g/L" yname="total time, h" />
          <line x1={X(GEL_OVER_E)} x2={X(GEL_OVER_E)} y1={226} y2={34} stroke={DIM} strokeDasharray="5 4" /><line x1={X(LAST_BY_HAND)} x2={X(LAST_BY_HAND)} y1={226} y2={34} stroke={DIM} strokeDasharray="5 4" />
          {both.map((b) => { const c = b.id === end ? FLOW : DIM, m = least(b.id); return (
            <g key={b.id}><path d={line(GRID[b.id].filter((q) => q.t <= 9.6).map((q): Pt => [X(q.at), Yz(q.t)]))} fill="none" stroke={c} strokeWidth={b.id === end ? 2.6 : 1.6} />
              <circle data-least={b.id} data-at={m.at} cx={X(m.at)} cy={Yz(m.t)} r={5} fill={c} stroke={PAPER} /></g>); })}
          {r.t <= 9.6 && <circle cx={X(at)} cy={Yz(r.t)} r={8} fill="none" stroke={INK} strokeWidth={2} />}
          <L x={X(114)} y={Yz(9.22)} bold={end === "thenConc"}>{both[0]!.n}</L><L x={X(118)} y={Yz(7.9)} bold={end === "last"}>{both[1]!.n}</L>
          <L x={X(LAST_BY_HAND) - 4} y={46} anchor="end">{f(LAST_BY_HAND, 1)}</L><L x={X(GEL_OVER_E) + 4} y={46}>{f(GEL_OVER_E, 1)}</L>
        </svg>
      </Panels>
      <Key items={PARTS.filter((p) => p.id !== "t3" || end === "thenConc").map((p) => ({ color: p.c, name: p.name }))} />
          </Frame>
  );
}

// ---- 6. what the models promise --------------------------------------------------------------------------------------

export function PromiseFigure(): JSX.Element {
  const X = scale(8, 10, 128, 410), rows = [{ d: "A" as const, y: 66, n: ["readings", "up to 40 g/L"] }, { d: "B" as const, y: 126, n: ["readings", "up to 150 g/L"] }], real = MODELS.B.comes.t;
  return (
    <Frame id="promise" caption={`Total time that the fitted models announce for the same batch and the same area.  Dot: the fit.  Bar: the times when the gel concentration is held at either end of its interval and the film coefficient is fitted again.  Dashed: the time on the rig that generated the synthetic readings.`}>
      <svg viewBox="0 0 430 206" style={wide(620)} role="img" aria-label="Range of the total time announced by two fits, beside the time on the rig">
        {[8, 8.5, 9, 9.5, 10].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={166} y2={28} stroke={DIM} strokeOpacity={0.22} /><T x={X(v)} y={182}>{v}</T></g>)}<line x1={128} x2={410} y1={166} y2={166} stroke={INK} /><T x={410} y={198} anchor="end" fill={DIM}>hours</T>
        <line x1={X(real)} x2={X(real)} y1={166} y2={28} stroke={INK} strokeWidth={1.8} strokeDasharray="6 4" /><L x={X(real)} y={22} anchor="middle" bold>on the rig: {f(real, 2)} h</L>
        {rows.map((r) => { const p = MODELS[r.d].promised.map((q) => q.t), lo = Math.min(...p), hi = Math.max(...p); return (
          <g key={r.d} data-promise={r.d} data-lo={lo} data-hi={hi}><line x1={X(lo)} x2={X(hi)} y1={r.y} y2={r.y} stroke={r.d === "A" ? HEAT : COLD} strokeWidth={12} strokeOpacity={0.45} /><circle cx={X(p[1]!)} cy={r.y} r={6} fill={r.d === "A" ? HEAT : COLD} stroke={PAPER} />
            {r.n.map((s, i) => <T key={s} x={120} y={r.y - 3 + i * 14} anchor="end">{s}</T>)}<L x={X(hi) + 6} y={r.y - 12} anchor={r.d === "A" ? "end" : "start"}>{f(lo, 2)} to {f(hi, 2)} h</L></g>); })}
      </svg>
    </Frame>
  );
}

// ---- 7. time against water --------------------------------------------------------------------------------------------

export function FrontFigure({ at }: { at: number }): JSX.Element {
  const X = scale(0, 500, 46, 410), Y = scale(8, 10, 246, 28), rows = GRID.thenConc.filter((r) => r.water <= 500), good = front("thenConc"), low = least("thenConc"), chosen = rows.find((r) => r.at === at);
  const label = [50, 70, 90, 130, 160, 200];
  return (
    <Frame id="front" caption="Every dot is a run with another switch; the number beside it is the concentration at which its wash begins, in g/L.  Green: no other run is better in both time and water.  The other dots: some green run needs less time and less water.  The ring is the row chosen in the previous section.">
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Total time against wash water for the recipes with a last concentration">
        <Axes x0={46} x1={410} y0={246} y1={28} X={X} Y={Y} xt={[0, 100, 200, 300, 400, 500]} yt={[8, 8.5, 9, 9.5, 10]} xname="wash water, L" yname="total time, h" />
        <path d={line(rows.map((r): Pt => [X(r.water), Y(r.t)]))} fill="none" stroke={DIM} strokeWidth={1.5} strokeDasharray="5 4" /><path d={line(good.map((r): Pt => [X(r.water), Y(r.t)]))} fill="none" stroke={FLOW} strokeWidth={3} />
        {rows.map((r) => <circle key={r.at} data-front={good.includes(r) ? r.at : undefined} cx={X(r.water)} cy={Y(r.t)} r={4} fill={good.includes(r) ? FLOW : DIM} stroke={PAPER} />)}
        {rows.filter((r) => label.includes(r.at)).map((r) => <L key={r.at} x={X(r.water) + (r.at > 110 ? -7 : 5)} y={Y(r.t) + (r.at > 110 ? 13 : 17)} anchor={r.at > 110 ? "end" : "start"}>{r.at}</L>)}
        {chosen && <circle cx={X(chosen.water)} cy={Y(chosen.t)} r={8} fill="none" stroke={INK} strokeWidth={2} />}
        <L x={X(low.water) + 2} y={Y(low.t) + 26} anchor="middle" bold>least time</L>
      </svg>
      <Key items={[{ color: FLOW, name: "a choice" }, { color: DIM, name: "beaten in both" }]} />
    </Frame>
  );
}

// ---- 8. a test that fits in an afternoon -------------------------------------------------------------------------------------

export function AfternoonFigure(): JSX.Element {
  const a = AFTERNOON, rows = a.rows as unknown as readonly (readonly [number, number, number])[], X = scale(0, 3, 46, 288), Yv = scale(0, 2.2, 226, 28), Yj = scale(0, 40, 226, 28);
  const plot = (Y: (v: number) => number, col: 1 | 2, yt: number[], yname: string, labels: readonly { x: number; y: number; s: string; a?: "start" | "end" }[]): JSX.Element => (
    <svg viewBox="0 0 300 276" style={wide(430)} role="img" aria-label={`${yname} against time in the bench test`}>
      <Axes x0={46} x1={288} y0={226} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3]} yt={yt} xname="time, h" yname={yname} />
      <line x1={X(a.t1)} x2={X(a.t1)} y1={226} y2={34} stroke={DIM} strokeDasharray="5 4" /><L x={X(a.t1) + 4} y={44}>water on</L>
      <path d={line(rows.map((r): Pt => [X(r[0]), Y(r[col])]))} fill="none" stroke={FLOW} strokeWidth={2.6} />{labels.map((q) => <L key={q.s} x={X(q.x)} y={Y(q.y)} anchor={q.a ?? "start"} bold>{q.s}</L>)}
    </svg>
  );
  return (
    <Frame id="afternoon" caption={`What the fitted model expects of a test on the bench itself: ${f(a.V0, 0)} L at ${f(a.C0, 0)} g/L on ${a.area} m², concentrated to ${f(a.at, 0)} g/L and then washed with one volume of water.  First plot: liquid in the vessel.  Second plot: flux.  From the run.`}>
      <Panels>
        {plot(Yv, 1, [0, 0.5, 1, 1.5, 2], "volume, L", [{ x: 0.12, y: 2.06, s: `${f(a.V0, 1)} L` }, { x: 2.1, y: 0.45, s: `${f(a.V, 2)} L` }])}
        {plot(Yj, 2, [0, 10, 20, 30, 40], "flux, L/(m² h)", [{ x: 0.1, y: 34, s: f(a.J0, 1) }, { x: 2.1, y: 14, s: f(a.J, 1) }])}
      </Panels>
    </Frame>
  );
}
