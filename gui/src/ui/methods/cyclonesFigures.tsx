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

/*---------------------------------------------------------------------------*\
  cyclonesFigures -- the seven figures of the chapter `cyclones` (BACKLOG
  C1033, part 2): the cyclone in section and in plan, the flight of a particle
  across the gas layer, the grade curves of five models, a dust class by class,
  the dust that escapes against the loading, cut size against pressure drop for
  one, four and sixteen cyclones, and the cyclone in front of a bag filter.
  They compute pixel positions only; every value is handed in or read from
  cyclonesFacts.  Frame, panels and axes are those of
  solidLiquidSeparationFigures.
\*---------------------------------------------------------------------------*/

import {
  Axes, BLUE, BOLD, F, Figure, Heads, INK, LINE, ORANGE, Panel, RED, SMALL, TEAL, TEXT, linear, logarithmic, path, type Axis, type Frame, type Pt,
} from "./solidLiquidSeparationFigures.js";
import {
  COARSE_DUST, DESIGN, DIAMETERS, DUST, FILTER_CURVE, FINE_DUST, LIMIT_LOADING, LOADS, MODELS, MODEL_NAME, PARALLEL, SHEET, TRAIN,
  crossed, escapeAtFixedEfficiency, g2, g3, grams, milligrams, modelOf, pct, type BodyView, type Dust,
} from "./cyclonesFacts.js";

const GRAPE = "var(--mantine-color-grape-6)";
const K = DUST.kpis;
const pickTicks = (lo: number, hi: number, a: number, b: number, ticks: readonly number[]): Axis => ({ ...logarithmic(lo, hi, a, b), ticks, minor: [] });

/** A dimension line with its two marks and its letter. */
function Span({ x1, y1, x2, y2, text, tx, ty, anchor = "middle" }: { x1: number; y1: number; x2: number; y2: number; text: string; tx: number; ty: number; anchor?: "start" | "middle" | "end" }): JSX.Element {
  const v = x1 === x2, m = 4;
  return (
    <g stroke={INK}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <line x1={x1 - (v ? m : 0)} x2={x1 + (v ? m : 0)} y1={y1 - (v ? 0 : m)} y2={y1 + (v ? 0 : m)} />
      <line x1={x2 - (v ? m : 0)} x2={x2 + (v ? m : 0)} y1={y2 - (v ? 0 : m)} y2={y2 + (v ? 0 : m)} />
      <text x={tx} y={ty} textAnchor={anchor} {...BOLD} stroke="none">{text}</text>
    </g>
  );
}

// ---- (a) section and plan --------------------------------------------------------------------

/** One spiral seen from the side, cut into its front and back halves. */
function spiral(turns: number, radius: (s: number) => number, yOf: (s: number) => number, cx: number): { front: Pt[][]; back: Pt[][] } {
  const front: Pt[][] = [], back: Pt[][] = [];
  for (let half = 0; half < turns * 2; half++) {
    const pts: Pt[] = [];
    for (let j = 0; j <= 12; j++) {
      const s = (half + j / 12) / (turns * 2), a = Math.PI * (half + j / 12);
      pts.push([cx - radius(s) * Math.cos(a), yOf(s) + 5 * Math.sin(a)]);
    }
    (half % 2 ? back : front).push(pts);
  }
  return { front, back };
}

export function SectionFigure(): JSX.Element {
  const u = 86, c = 150, top = 78, r = u / 2, R = DESIGN;
  const y = (x: number): number => top + x * u, tube = (R.exitDiameter * u) / 2, tip = (R.dustOutlet * u) / 2;
  const yc = y(R.cylinderHeight), yb = y(R.totalHeight), ys = y(R.vortexLength);
  const wall = (yy: number): number => (yy <= yc ? r : r - ((r - tip) * (yy - yc)) / (yb - yc));
  const yo = (s: number): number => top + 24 + s * (yb - 34 - top - 24);
  const yi = (s: number): number => yb - 40 - s * (yb - 40 - (top - 32));
  const outer = spiral(5, (s) => wall(yo(s)) * 0.82, yo, c), inner = spiral(6, (s) => 5 + 6 * s, yi, c);
  const P = 150, Ro = 92, Ri = Ro * R.exitDiameter, b = Ro * 2 * R.inletWidth, cy = 176;
  const particle: Pt[] = Array.from({ length: 81 }, (_, i) => {
    const a = (i / 80) * 1.6 * 2 * Math.PI, q = Ro - b / 2 + (b / 2 - 4) * (i / 80);
    return [P + q * Math.sin(a), cy - q * Math.cos(a)];
  });
  const gas: Pt[] = Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * 0.86 * 2 * Math.PI, q = Ro - b * 0.72;
    return [P + q * Math.sin(a), cy - q * Math.cos(a)];
  });
  return (
    <Figure id="section"
      legend={[{ text: "gas on its way down", colour: BLUE }, { text: "gas on its way up", colour: TEAL }, { text: "path of a particle", colour: RED }]}
      caption="Left: section of a cyclone of the standard design, drawn to scale, with six of its lengths and the body diameter. Right: the same cyclone from above. The gas enters along the wall through a slot of height a and width b, turns down near the wall and leaves upward through the exit tube. The two spirals are a sketch.">
      <Panel w={300} h={478} label="Section of a cyclone: a cylinder that ends in a cone, an exit tube on the axis, one spiral down near the wall and one up at the center">
        <Heads id="cy-s" colours={{ g: TEAL, d: RED }} />
        <rect x={c - r} y={top} width={R.inletWidth * u} height={R.inletHeight * u} fill={ORANGE} fillOpacity={0.35} stroke={ORANGE} />
        {outer.back.map((p, i) => <path key={i} d={path(p)} fill="none" stroke={BLUE} strokeWidth={1.4} strokeOpacity={0.35} />)}
        {inner.back.map((p, i) => <path key={i} d={path(p)} fill="none" stroke={TEAL} strokeWidth={1.4} strokeOpacity={0.4} />)}
        {inner.front.map((p, i) => <path key={i} d={path(p)} fill="none" stroke={TEAL} strokeWidth={2} />)}
        {outer.front.map((p, i) => <path key={i} d={path(p)} fill="none" stroke={BLUE} strokeWidth={2} />)}
        <path d={`M${c - tube},${top} L${c - r},${top} L${c - r},${yc} L${c - tip},${yb} M${c + tip},${yb} L${c + r},${yc} L${c + r},${top} L${c + tube},${top}`} fill="none" stroke="currentColor" strokeWidth={2} />
        <path d={`M${c - tube},${top - 34} L${c - tube},${ys} M${c + tube},${top - 34} L${c + tube},${ys}`} fill="none" stroke="currentColor" strokeWidth={2} />
        <line x1={c} x2={c} y1={top - 38} y2={top - 62} stroke={TEAL} strokeWidth={2.4} markerEnd="url(#cy-s-g)" />
        <text x={c + 10} y={top - 54} {...TEXT}>clean gas</text>
        <line x1={c} x2={c} y1={yb + 2} y2={yb + 18} stroke={RED} strokeWidth={2.4} markerEnd="url(#cy-s-d)" />
        <text x={c + 50} y={yb + 14} {...TEXT}>dust</text>
        <text x={c - tube - 8} y={top - 26} textAnchor="end" {...SMALL}>exit tube, Dₑ wide</text>
        <text x={c - r - 24} y={y(R.inletHeight / 2) + 4} textAnchor="end" {...BOLD}>a</text>
        <Span x1={c - r - 14} x2={c - r - 14} y1={top} y2={y(R.inletHeight)} text="" tx={0} ty={0} />
        <Span x1={c - r - 62} x2={c - r - 62} y1={top} y2={ys} text="S" tx={c - r - 72} ty={(top + ys) / 2 + 4} anchor="end" />
        <line x1={c - r - 62} x2={c - tube} y1={ys} y2={ys} stroke={INK} strokeDasharray="2 3" />
        <Span x1={c + r + 22} x2={c + r + 22} y1={top} y2={yc} text="h" tx={c + r + 32} ty={(top + yc) / 2 + 4} anchor="start" />
        <Span x1={c + r + 62} x2={c + r + 62} y1={top} y2={yb} text="H" tx={c + r + 72} ty={(top + yb) / 2 + 4} anchor="start" />
        <line x1={c + r} x2={c + r + 62} y1={top} y2={top} stroke={INK} strokeDasharray="2 3" />
        <Span x1={c - tip} x2={c + tip} y1={yb + 5} y2={yb + 5} text="B" tx={c - tip - 10} ty={yb + 10} anchor="end" />
        <Span x1={c - r} x2={c + r} y1={yb + 34} y2={yb + 34} text="D" tx={c} ty={yb + 50} />
        <path d={`M${c - r},${yc + 6} L${c - r},${yb + 30} M${c + r},${yc + 6} L${c + r},${yb + 30}`} stroke={INK} strokeDasharray="2 4" strokeOpacity={0.6} />
      </Panel>
      <Panel w={300} h={330} label="Plan of the same cyclone: the gas enters along the wall and a particle moves outward across the layer of gas while it turns">
        <Heads id="cy-p" colours={{ g: BLUE, d: RED }} />
        <path d={`M20,${cy - Ro} L${P},${cy - Ro} A${Ro},${Ro} 0 1 1 ${P - Math.sqrt(Ro * Ro - (Ro - b) ** 2)},${cy - Ro + b} L20,${cy - Ro + b}`} fill={ORANGE} fillOpacity={0.1} stroke="currentColor" strokeWidth={2} />
        <circle cx={P} cy={cy} r={Ri} fill={TEAL} fillOpacity={0.16} stroke="currentColor" strokeWidth={2} />
        <text x={P} y={cy - 2} textAnchor="middle" {...TEXT}>exit tube</text><text x={P} y={cy + 14} textAnchor="middle" {...SMALL}>gas leaves up</text>
        <line x1={24} x2={P} y1={cy - Ro + b * 0.72} y2={cy - Ro + b * 0.72} stroke={BLUE} strokeWidth={2} />
        <path d={path(gas)} fill="none" stroke={BLUE} strokeWidth={2} markerEnd="url(#cy-p-g)" />
        <line x1={24} x2={P} y1={cy - Ro + b / 2} y2={cy - Ro + b / 2} stroke={RED} strokeWidth={1.8} strokeDasharray="4 3" />
        <path d={path(particle)} fill="none" stroke={RED} strokeWidth={1.8} strokeDasharray="4 3" markerEnd="url(#cy-p-d)" />
        <Span x1={12} x2={12} y1={cy - Ro} y2={cy - Ro + b} text="b" tx={12} ty={cy - Ro - 8} />
        <text x={24} y={cy - Ro - 14} {...SMALL}>dusty gas enters</text>
        <Span x1={P - Ro} x2={P + Ro} y1={cy + Ro + 18} y2={cy + Ro + 18} text="D" tx={P} ty={cy + Ro + 36} />
      </Panel>
    </Figure>
  );
}

// ---- (b) the flight of a particle ------------------------------------------------------------

export function FlightFigure(): JSX.Element {
  const f: Frame = { left: 48, right: 346, top: 44, bottom: 214 }, N = K.numberOfTurns, d = K.d50_micron;
  const x = linear(0, N, f.left, f.right, N), y = (q: number): number => f.bottom - q * (f.bottom - f.top);
  const lines = [{ s: 2, c: BLUE }, { s: 1, c: RED }, { s: 0.5, c: TEAL }] as const;
  return (
    <Figure id="flight"
      legend={lines.map((l) => ({ text: `${g3(l.s * d)} µm`, colour: l.c }))}
      caption="Left: the forces on a particle that turns with the gas, in the plane of the turn. Right: the layer of gas unrolled, from the inner edge to the wall. The three particles start in the middle of the layer; the one of the cut size meets the wall at the end of the last turn.">
      <Panel w={250} h={262} label="A particle turning with the gas: the centrifugal force points to the wall and the drag of the gas points inward">
        <Heads id="cy-f" colours={{ c: RED, d: ORANGE, v: BLUE }} />
        <path d="M20,86 A150,150 0 0 1 230,86" fill="none" stroke="currentColor" strokeWidth={3} />
        <text x={125} y={26} textAnchor="middle" {...SMALL}>wall</text>
        <path d="M44,150 A118,118 0 0 1 206,150" fill="none" stroke={BLUE} strokeWidth={1.6} strokeDasharray="5 4" markerEnd="url(#cy-f-v)" />
        <text x={200} y={174} textAnchor="middle" fontSize={F} fill={BLUE}>gas, velocity v</text>
        <circle cx={125} cy={118} r={11} fill={INK} fillOpacity={0.3} stroke="currentColor" strokeWidth={1.6} />
        <line x1={125} x2={125} y1={106} y2={54} stroke={RED} strokeWidth={3} markerEnd="url(#cy-f-c)" />
        <text x={142} y={102} fontSize={F} fill={RED}>centrifugal force</text>
        <line x1={125} x2={125} y1={130} y2={182} stroke={ORANGE} strokeWidth={3} markerEnd="url(#cy-f-d)" />
        <text x={116} y={186} textAnchor="end" fontSize={F} fill={ORANGE}>drag of the gas</text>
        <circle cx={125} cy={236} r={2.5} fill="currentColor" /><text x={134} y={240} {...SMALL}>axis</text>
      </Panel>
      <Panel w={360} h={262} label={`Distance to the wall against turns: ${g3(d)} micrometers reaches the wall at ${N} turns, twice that size much earlier and half that size never`}>
        <rect x={f.left} y={f.top} width={f.right - f.left} height={f.bottom - f.top} fill={ORANGE} fillOpacity={0.08} />
        <line x1={f.left} x2={f.right} y1={f.top} y2={f.top} stroke="currentColor" strokeWidth={3} />
        <text x={(f.left + f.right) / 2} y={f.top - 8} textAnchor="middle" {...SMALL}>wall</text>
        <line x1={f.left} x2={f.right} y1={y(0.5)} y2={y(0.5)} stroke={LINE} strokeDasharray="2 4" />
        <line x1={f.left} x2={f.right} y1={f.bottom} y2={f.bottom} stroke={INK} />
        {x.ticks.map((v) => <g key={v}><line x1={x.of(v)} x2={x.of(v)} y1={f.bottom} y2={f.bottom + 6} stroke={INK} /><text x={x.of(v)} y={f.bottom + 19} textAnchor="middle" {...SMALL}>{v}</text></g>)}
        <text x={(f.left + f.right) / 2} y={f.bottom + 38} textAnchor="middle" {...SMALL}>turns of the gas</text>
        <text transform={`translate(20 ${(f.top + f.bottom) / 2}) rotate(-90)`} textAnchor="middle" {...SMALL}>layer of width b</text>
        {lines.map((l) => {
          const end = Math.min(N, N / (l.s * l.s));
          return <g key={l.s}><path d={path([[x.of(0), y(0.5)], [x.of(end), y(crossed(l.s, end))]])} fill="none" stroke={l.c} strokeWidth={2.4} />
            <circle cx={x.of(end)} cy={y(crossed(l.s, end))} r={4.5} fill={l.c} /></g>;
        })}
      </Panel>
    </Figure>
  );
}

// ---- (c) five grade curves -------------------------------------------------------------------

const STYLE: Record<string, { colour: string; dash?: string }> = {
  Lapple: { colour: BLUE }, LeithLicht: { colour: TEAL, dash: "8 4" }, IoziaLeith: { colour: RED, dash: "2 3" },
  Barth: { colour: ORANGE, dash: "10 3 2 3" }, Muschelknautz: { colour: GRAPE, dash: "5 3" },
};
export function GradeFigure(): JSX.Element {
  const f: Frame = { left: 44, right: 546, top: 30, bottom: 270 };
  const x = logarithmic(0.1, 100, f.left, f.right), y = linear(0, 100, f.bottom, f.top);
  return (
    <Figure id="grade"
      legend={MODELS.map((m) => ({ text: MODEL_NAME[m.model]!, ...STYLE[m.model]! }))}
      caption="Grade efficiency of one cyclone, one gas and one solid by the five models of the engine, with the seven lengths of the standard design. Each curve meets the line of 50 % at the cut size of its model. The five curves are calculations; a measurement on the same design decides between them.">
      <Panel w={560} h={318} label="Percentage captured against particle size for five models, all rising from near zero to one hundred percent but at different sizes">
        <Axes f={f} x={x} y={y} xLabel="diameter of the particle, µm (logarithmic)" yLabel="captured, %" />
        <line x1={f.left} x2={f.right} y1={y.of(50)} y2={y.of(50)} stroke={INK} strokeDasharray="6 4" />
        <text x={f.right - 4} y={y.of(50) + 16} textAnchor="end" {...SMALL}>half captured</text>
        {MODELS.map((m) => <path key={m.model} data-curve={m.model} d={path(m.size_um.map((s, i) => [x.of(s), y.of(m.eta[i]! * 100)] as const))} fill="none"
          stroke={STYLE[m.model]!.colour} strokeWidth={2.2} strokeDasharray={STYLE[m.model]!.dash} />)}
      </Panel>
    </Figure>
  );
}

// ---- (d) a dust, class by class --------------------------------------------------------------

function DustPanel({ dust, title, label }: { dust: Dust; title: string; label: string }): JSX.Element {
  const f: Frame = { left: 40, right: 336, top: 48, bottom: 206 }, n = dust.size.length, w = (f.right - f.left) / n;
  const y = linear(0, 32, f.bottom, f.top, 4);
  return (
    <Panel w={346} h={250} label={label}>
      <text x={f.left} y={16} {...BOLD}>{title}</text>
      <text x={4} y={34} {...SMALL}>mass of the dust, %</text>
      {y.ticks.map((v) => <g key={v}><line x1={f.left} x2={f.right} y1={y.of(v)} y2={y.of(v)} stroke={LINE} strokeDasharray="2 4" /><text x={f.left - 6} y={y.of(v) + 4} textAnchor="end" {...SMALL}>{v}</text></g>)}
      {dust.size.map((s, i) => {
        const m = dust.feed[i]! * 100, got = m * dust.eta[i]!, x0 = f.left + i * w + 7, bw = w - 14;
        return (
          <g key={s} data-class={g3(s)}>
            <rect x={x0} y={y.of(got)} width={bw} height={f.bottom - y.of(got)} fill={TEAL} fillOpacity={0.75} />
            <rect x={x0} y={y.of(m)} width={bw} height={y.of(got) - y.of(m)} fill={ORANGE} fillOpacity={0.8} />
            <text x={x0 + bw / 2} y={f.bottom + 17} textAnchor="middle" {...SMALL}>{g3(s)}</text>
          </g>
        );
      })}
      <line x1={f.left} x2={f.right} y1={f.bottom} y2={f.bottom} stroke={INK} />
      <text x={(f.left + f.right) / 2} y={f.bottom + 36} textAnchor="middle" {...SMALL}>size of the class, µm</text>
    </Panel>
  );
}
const SPLIT = [{ text: "captured", colour: TEAL }, { text: "leaves with the gas", colour: ORANGE }] as const;
export function DustFigure(): JSX.Element {
  return (
    <Figure id="dust" legend={SPLIT}
      caption="The same cyclone on two dusts of the same six sizes. Each bar is the mass of one size class in the feed, divided between the dust captured and the dust that leaves with the gas. The division of a class is the same in both; the mass in each class is what differs.">
      <DustPanel dust={COARSE_DUST} title="Dust of the case" label="Six size classes of the dust of the case, the small ones mostly escaping and the large ones captured" />
      <DustPanel dust={FINE_DUST} title="A finer dust" label="Six size classes of a finer dust, with more mass in the small classes and more dust escaping" />
    </Figure>
  );
}

// ---- (e) the dust that escapes against the loading -------------------------------------------

export function LoadingFigure(): JSX.Element {
  const f: Frame = { left: 40, right: 446, top: 40, bottom: 220 };
  const x = linear(0, 0.5, f.left, f.right), y = linear(0, 25, f.bottom, f.top);
  const cap = grams(LOADS[LOADS.length - 1]!.solidsEscaped_mass), stop = 0.14;
  return (
    <Figure id="loading"
      legend={[{ text: "with the effect of the loading", colour: GRAPE }, { text: "at a constant efficiency", colour: INK, dash: "6 4" }, { text: "runs", colour: GRAPE, dot: true }]}
      caption="Dust that leaves with the gas against the dust that enters, by the Muschelknautz model at a constant flow of gas. Up to the limit loading a constant share escapes. Beyond it the surplus is thrown to the wall at the inlet and the amount that escapes stays constant.">
      <Panel w={460} h={270} label="Dust that escapes against inlet loading: a straight rise up to the limit loading and a constant value beyond it">
        <Axes f={f} x={x} y={y} xLabel="dust per mass of gas at the inlet, kg/kg" yLabel="dust that escapes, g/s" />
        <line x1={x.of(LIMIT_LOADING)} x2={x.of(LIMIT_LOADING)} y1={f.top} y2={f.bottom} stroke={INK} strokeDasharray="2 3" />
        <text x={x.of(LIMIT_LOADING) - 6} y={f.top + 12} textAnchor="end" {...SMALL}>limit</text>
        <path d={path([[x.of(0), y.of(0)], [x.of(stop), y.of(grams(escapeAtFixedEfficiency(stop)))]])} stroke={INK} strokeDasharray="6 4" strokeWidth={1.8} fill="none" />
        <path d={path([[x.of(0), y.of(0)], [x.of(LIMIT_LOADING), y.of(cap)], [x.of(0.5), y.of(cap)]])} stroke={GRAPE} strokeWidth={2.4} fill="none" />
        {LOADS.map((r) => <circle key={r.loading} cx={x.of(r.loading)} cy={y.of(grams(r.solidsEscaped_mass))} r={4.5} fill="none" stroke={GRAPE} strokeWidth={2} />)}
      </Panel>
    </Figure>
  );
}

// ---- (f) cut size against pressure drop ------------------------------------------------------

const LINE_OF: Record<number, string> = { 1: BLUE, 4: INK, 16: GRAPE };
export function TradeFigure({ view }: { view: BodyView }): JSX.Element {
  const f: Frame = { left: 40, right: 376, top: 40, bottom: 290 };
  const x = pickTicks(0.6, 9, f.left, f.right, [1, 2, 3, 5, 8]), y = pickTicks(1.2, 7, f.bottom, f.top, [1.5, 2, 3, 4, 5, 6]);
  const pts = (n: number): Pt[] => (n === 1 ? DIAMETERS : PARALLEL.filter((r) => r.number === n)).map((r) => [x.of(r.dP_cyclone / 1000), y.of(r.d50_micron)] as const);
  const [lo, hi] = SHEET.pressure.efficient;
  return (
    <Figure id="trade"
      legend={[{ text: "one cyclone", colour: BLUE }, { text: "four in parallel", colour: INK }, { text: "sixteen in parallel", colour: GRAPE }, { text: "the diameter of the control", colour: RED, dot: true },
        { text: "dust captured", colour: TEAL }, { text: "dust that leaves with the gas", colour: ORANGE }]}
      caption={`Left: cut size against pressure drop for the same gas and dust, on logarithmic axes; every point is a run. Along a line the cyclones get smaller to the right. The shaded band is the ${g3(lo / 1000)} to ${g3(hi / 1000)} kPa printed for high-efficiency cyclones. Right: the dust of the case at the diameter of the control.`}>
      <Panel w={390} h={338} label="Cut size against pressure drop: the line of one cyclone falls slowly to the right, and the lines of four and sixteen cyclones lie below it">
        <rect x={x.of(lo / 1000)} y={f.top} width={x.of(hi / 1000) - x.of(lo / 1000)} height={f.bottom - f.top} fill={INK} fillOpacity={0.14} />
        <Axes f={f} x={x} y={y} xLabel="pressure drop, kPa (logarithmic)" yLabel="cut size, µm (logarithmic)" />
        {[1, 4, 16].map((n) => <g key={n} data-line={n}><path d={path(pts(n))} fill="none" stroke={LINE_OF[n]} strokeWidth={2.2} />{pts(n).map(([a, b]) => <circle key={a} cx={a} cy={b} r={3.2} fill={LINE_OF[n]} />)}</g>)}
        <circle data-point="live" cx={x.of(view.dP / 1000)} cy={y.of(view.d50)} r={7.5} fill="none" stroke={RED} strokeWidth={2.6} />
      </Panel>
      <DustPanel dust={view.dust} title={`Body of ${g3(view.D)} m: ${pct(view.eta)} % captured`} label={`Six size classes of the dust of the case at a body diameter of ${g3(view.D)} meters`} />
    </Figure>
  );
}

// ---- (g) a cyclone in front of a filter ------------------------------------------------------

export function TrainFigure(): JSX.Element {
  const f: Frame = { left: 52, right: 346, top: 36, bottom: 216 };
  const x = logarithmic(0.1, 100, f.left, f.right), y = logarithmic(0.001, 100, f.bottom, f.top), lap = modelOf("Lapple");
  const curve = (size: readonly number[], eta: readonly number[]): Pt[] =>
    size.map((s, i) => [s, (1 - eta[i]!) * 100] as const).filter(([, p]) => p >= 0.001).map(([s, p]) => [x.of(s), y.of(p)] as const);
  const arrow = (x1: number, y1: number, x2: number, y2: number, c: string, id: string): JSX.Element => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={2.2} markerEnd={`url(#cy-t-${id})`} />;
  return (
    <Figure id="train"
      legend={[{ text: "cyclone", colour: BLUE }, { text: "bag filter", colour: ORANGE }]}
      caption="Left: the dust of the case through the cyclone and then through the bag filter; the numbers are flows of dust. Right: the share of each size that escapes from each machine alone, on logarithmic axes. The cyclone lets the small sizes through and the filter lets through less than two percent of any size.">
      <Panel w={330} h={262} label="Dusty gas enters a cyclone and then a bag filter, with the flow of dust written on each line">
        <Heads id="cy-t" colours={{ g: INK, d: RED }} />
        <path d="M92,72 L148,72 L148,126 L126,176 L114,176 L92,126 z" fill={BLUE} fillOpacity={0.12} stroke={BLUE} strokeWidth={2} />
        <path d="M112,50 L112,94 M128,50 L128,94" stroke={BLUE} strokeWidth={2} />
        <path d="M206,72 L282,72 L282,140 L252,176 L236,176 L206,140 z" fill={ORANGE} fillOpacity={0.12} stroke={ORANGE} strokeWidth={2} />
        {[216, 238, 260].map((a) => <path key={a} d={`M${a},86 L${a},128 A6,6 0 0 0 ${a + 12},128 L${a + 12},86 z`} fill="none" stroke={ORANGE} strokeWidth={1.4} />)}
        {arrow(10, 84, 88, 84, INK, "g")}
        <path d="M120,48 L120,34 L176,34 L176,150" fill="none" stroke={INK} strokeWidth={2.2} />{arrow(176, 150, 202, 150, INK, "g")}
        {arrow(244, 70, 244, 36, INK, "g")}
        {arrow(120, 180, 120, 206, RED, "d")}{arrow(244, 180, 244, 206, RED, "d")}
        <text x={8} y={70} {...TEXT}>{g3(grams(K.solidsIn_mass))} g/s</text>
        <text x={148} y={24} textAnchor="middle" {...TEXT}>{g3(grams(TRAIN.solidsIn_mass))} g/s</text>
        <text x={254} y={44} {...TEXT}>{g3(milligrams(TRAIN.solidsEscaped_mass))} mg/s</text>
        <text x={120} y={224} textAnchor="middle" {...TEXT}>{g3(grams(K.solidsCaptured_mass))} g/s</text>
        <text x={244} y={224} textAnchor="middle" {...TEXT}>{g3(grams(TRAIN.solidsCaptured_mass))} g/s</text>
        <text x={120} y={246} textAnchor="middle" {...BOLD}>cyclone</text><text x={244} y={246} textAnchor="middle" {...BOLD}>bag filter</text>
      </Panel>
      <Panel w={360} h={264} label="Percentage that escapes against particle size, for the cyclone and for the bag filter">
        <Axes f={f} x={x} y={{ ...y, minor: [] }} xLabel="diameter of the particle, µm (logarithmic)" yLabel="escapes, % (logarithmic)" yText={(v) => (v < 0.01 ? "0.001" : g2(v))} />
        <path d={path(curve(lap.size_um, lap.eta))} fill="none" stroke={BLUE} strokeWidth={2.4} />
        <path d={path(curve(FILTER_CURVE.diameter_micron, FILTER_CURVE.grade_efficiency))} fill="none" stroke={ORANGE} strokeWidth={2.4} />
      </Panel>
    </Figure>
  );
}
