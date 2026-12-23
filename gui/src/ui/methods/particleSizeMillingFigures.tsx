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
  particleSizeMillingFigures -- the five figures of the chapter
  `particle-size-milling` (BACKLOG C1033, part 3): one distribution by class
  and cumulative on one size axis, the feed and the products of the mill, the
  breakage of one class, the partition curve of a screen, and the closed
  circuit drawn as equipment.  They compute pixel positions only; every value
  is handed in or read from particleSizeMillingFacts.
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

import {
  CIRCUIT, DECLARED, MILL, POWDERS, SHARES, TOP, circuitPower, g2, g3, g4, passing, pct, rate, tph, type MillView,
} from "./particleSizeMillingFacts.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const BLUE = "var(--mantine-color-blue-6)", ORANGE = "var(--mantine-color-orange-6)", TEAL = "var(--mantine-color-teal-6)";
const SMALL = { fontSize: 11, fill: INK } as const;
const TEXT = { fontSize: 11, fill: "currentColor" } as const;

type Pt = readonly [number, number];
const path = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

function Figure({ id, label, w, h, caption, legend, children }: {
  id: string; label: string; w: number; h: number; caption: string; legend?: readonly { text: string; colour: string; dash?: string }[]; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box data-figure={id} style={{ width: "100%", maxWidth: w }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ display: "block" }} role="img" aria-label={label}>
        <title>{label}</title>
        {children}
      </svg>
      {legend && (
        <Box style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px", fontSize: 11, color: INK }}>
          {legend.map((l) => (
            <span key={l.text}><svg width={22} height={10} style={{ verticalAlign: "middle", marginRight: 4 }}>
              <line x1={0} x2={22} y1={5} y2={5} stroke={l.colour} strokeWidth={2} strokeDasharray={l.dash} /></svg>{l.text}</span>
          ))}
        </Box>
      )}
      <Box data-figure-caption="" style={{ margin: "4px 0 0", fontSize: 12, color: INK }}>{caption}</Box>
    </Box>
  );
}

/** A size axis in decades (minor ticks at 2 to 9 times each) and a percentage axis. */
interface Frame { x: (v: number) => number; y: (f: number) => number; left: number; right: number; top: number; bottom: number }
function frame(lo: number, hi: number, w: number, top: number, bottom: number, yMax = 1, left = 46, margin = 14): Frame {
  const right = w - margin, a = Math.log10(lo), b = Math.log10(hi);
  return { left, right, top, bottom, x: (v) => left + ((Math.log10(Math.max(v, lo)) - a) / (b - a)) * (right - left), y: (f) => bottom - (f / yMax) * (bottom - top) };
}
export function decades(lo: number, hi: number): { major: number[]; minor: number[] } {
  const major: number[] = [], minor: number[] = [];
  for (let d = Math.floor(Math.log10(lo)); d <= Math.ceil(Math.log10(hi)); d++)
    for (let m = 1; m < 10; m++) {
      const v = m * 10 ** d;
      if (v < lo * 0.999 || v > hi * 1.001) continue;
      (m === 1 ? major : minor).push(Number(v.toPrecision(6)));
    }
  return { major, minor };
}
function SizeAxis({ f, lo, hi, label, extra = [] }: { f: Frame; lo: number; hi: number; label?: string; extra?: readonly number[] }): JSX.Element {
  const t = decades(lo, hi);
  return (
    <g>
      <line x1={f.left} x2={f.right} y1={f.bottom} y2={f.bottom} stroke={INK} />
      {t.minor.map((v) => <line key={v} x1={f.x(v)} x2={f.x(v)} y1={f.bottom} y2={f.bottom + 3} stroke={INK} />)}
      {[...t.major, ...extra].map((v) => (
        <g key={v}><line x1={f.x(v)} x2={f.x(v)} y1={f.bottom} y2={f.bottom + 6} stroke={INK} />
          {label && <text x={f.x(v)} y={f.bottom + 18} textAnchor="middle" {...SMALL}>{v}</text>}</g>
      ))}
      {label && <text x={(f.left + f.right) / 2} y={f.bottom + 33} textAnchor="middle" {...SMALL}>{label}</text>}
    </g>
  );
}
function PercentAxis({ f, ticks, label }: { f: Frame; ticks: readonly number[]; label: string }): JSX.Element {
  return (
    <g>
      <line x1={f.left} x2={f.left} y1={f.top} y2={f.bottom} stroke={INK} />
      {ticks.map((v) => (
        <g key={v}><line x1={f.left} x2={f.right} y1={f.y(v)} y2={f.y(v)} stroke={GRID} strokeDasharray="2 4" />
          <text x={f.left - 5} y={f.y(v) + 4} textAnchor="end" {...SMALL}>{Math.round(v * 100)}</text></g>
      ))}
      <text x={4} y={f.top - 8} {...SMALL}>{label}</text>
    </g>
  );
}
/** The cumulative curve from the class edges: straight between them on the size axis, and linear in size inside the pan. */
function cumulative(f: Frame, lo: number, upper: readonly number[], pass: readonly number[]): Pt[] {
  const x0 = upper[0]!, p0 = pass[0]!, out: Pt[] = [];
  for (let i = 0; i < 12 && lo < x0; i++) { const v = lo * (x0 / lo) ** (i / 12); out.push([f.x(v), f.y((p0 * v) / x0)]); }
  upper.forEach((u, i) => out.push([f.x(u), f.y(pass[i]!)]));
  return out;
}

// ---- (a) one distribution, two drawings --------------------------------------------------

export function DistributionFigure(): JSX.Element {
  const W = 620, lo = 10, hi = 2000, b = POWDERS.blend, e = b.edges_um, p = passing(b.massFrac);
  const bars = frame(lo, hi, W, 26, 150, 0.2), cum = frame(lo, hi, W, 186, 396);
  const rule = (d: number, at: number, name: string, colour: string): JSX.Element => (
    <g data-read={name}>
      <path d={path([[cum.left, cum.y(at)], [cum.x(d), cum.y(at)], [cum.x(d), cum.bottom]])} fill="none" stroke={colour} strokeWidth={1.3} strokeDasharray="5 3" />
      <circle cx={cum.x(d)} cy={cum.y(at)} r={3.5} fill={colour} />
      <text x={cum.left + 8} y={cum.y(at) - 5} fontSize={11} fill={colour}>{name} = {g3(d)} µm: {Math.round(at * 100)} % is finer</text>
    </g>
  );
  return (
    <Figure id="distribution" w={W} h={436}
      label={`The blend of two powders by class and as a cumulative curve on one size axis; d50 is ${g3(b.d50_um)} µm and d80 is ${g3(b.d80_um)} µm`}
      caption="Each step of the lower curve across a class is the height of the bar above it. The bars change when the sieves change; the curve keeps its place.">
      <PercentAxis f={bars} ticks={[0, 0.05, 0.1, 0.15, 0.2]} label="mass in the class, %" />
      {b.massFrac.map((w, k) => e[k + 1]! > lo && (
        <rect key={k} data-class={k} x={bars.x(e[k]!)} y={bars.y(w)} width={bars.x(e[k + 1]!) - bars.x(e[k]!) - 1} height={bars.bottom - bars.y(w)} fill={BLUE} fillOpacity={0.45} stroke={BLUE} strokeWidth={0.8} />
      ))}
      <SizeAxis f={bars} lo={lo} hi={hi} />
      <PercentAxis f={cum} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} label="mass finer than the size, %" />
      <path data-line="cumulative" d={path(cumulative(cum, lo, e.slice(1), p))} fill="none" stroke={BLUE} strokeWidth={2} />
      {e.slice(1).map((u, k) => u > lo && <circle key={u} cx={cum.x(u)} cy={cum.y(p[k]!)} r={2} fill={BLUE} />)}
      {rule(b.d50_um, 0.5, "d50", TEAL)}{rule(b.d80_um, 0.8, "d80", ORANGE)}
      <SizeAxis f={cum} lo={lo} hi={hi} label="sieve size, µm (logarithmic)" />
    </Figure>
  );
}

// ---- (b) feed and products of the mill -----------------------------------------------------

export function MillFigure({ view }: { view: MillView }): JSX.Element {
  const W = 620, lo = 20, hi = 3000, f = frame(lo, hi, W, 26, 262);
  const line = (r: { x: readonly number[] }, y: readonly number[], colour: string, id: string, dash?: string): JSX.Element =>
    <path data-line={id} d={path(cumulative(f, lo, r.x, y))} fill="none" stroke={colour} strokeWidth={2} strokeDasharray={dash} />;
  const mark = (d: number, colour: string, id: string): JSX.Element => (
    <g data-d80={id}><line x1={f.x(d)} x2={f.x(d)} y1={f.y(0.8)} y2={f.bottom} stroke={colour} strokeDasharray="3 3" />
      <circle cx={f.x(d)} cy={f.y(0.8)} r={3.5} fill={colour} /></g>
  );
  return (
    <Figure id="mill" w={W} h={302}
      label="Cumulative curves of the feed of the mill and of its two products, with the d80 of each marked on the 80 % line"
      legend={[{ text: "feed", colour: INK, dash: "2 3" }, { text: "product, every particle stays the same time (plug flow)", colour: BLUE }, { text: "product, perfectly mixed mill", colour: ORANGE, dash: "7 4" }]}
      caption="Grinding moves the curve to the left. The dots on the 80 % line are the d80 of each stream; the step at the right end is the feed class that remains.">
      <PercentAxis f={f} ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]} label="mass finer than the size, %" />
      <SizeAxis f={f} lo={lo} hi={hi} label="sieve size, µm (logarithmic)" />
      {line(view.plug, view.plug.feed, INK, "feed", "2 3")}
      {line(view.plug, view.plug.product, BLUE, "plug")}
      {line(view.mixed, view.mixed.product, ORANGE, "mixed", "7 4")}
      {mark(view.plug.k["feed_d80_um"] ?? NaN, INK, "feed")}
      {mark(view.plug.k["product_d80_um"] ?? NaN, BLUE, "plug")}
      {mark(view.mixed.k["product_d80_um"] ?? NaN, ORANGE, "mixed")}
    </Figure>
  );
}

// ---- (c) one class breaking ----------------------------------------------------------------

export function BreakageFigure(): JSX.Element {
  const W = 700, n = TOP + 1, left = 8, cw = (W - 2 * left) / n, y0 = 150, bh = 30, base = 290, hMax = 66;
  const cx = (k: number): number => left + (k + 0.5) * cw, rMax = rate(TOP);
  const from = cx(TOP);
  return (
    <Figure id="breakage" w={W} h={330}
      label="The size classes in a row, finest at the left. Arrows carry the fragments of the coarsest class to the finer ones; bars below give the rate at which each class breaks."
      caption="Above: where the fragments of the coarsest class go, in percent of what breaks (their sum is 100). Every other sieve class sends its fragments to the classes on its left in the same way. Below: how fast each class breaks.">
      <defs><marker id="psm-tip" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L7,3.5 L0,7 z" fill={BLUE} /></marker></defs>
      <text x={left} y={14} {...TEXT}>breakage function: share of the fragments, %</text>
      {SHARES.map((b, k) => {
        const to = cx(k), h = 22 + (from - to) * 0.13;
        return <path key={k} data-arrow={k} d={`M${from},${y0 - 2} C${from},${y0 - 2 - h * 1.4} ${to},${y0 - 24 - h * 1.1} ${to},${y0 - 20}`} fill="none" stroke={BLUE} strokeOpacity={0.75} strokeWidth={0.8 + b * 12} markerEnd="url(#psm-tip)" />;
      })}
      {MILL.columns.x_um.map((x, k) => (
        <g key={x} data-class={k}>
          {k < TOP && <text x={cx(k)} y={y0 - 5} textAnchor="middle" {...TEXT}>{g2(SHARES[k]! * 100)}</text>}
          <rect x={left + k * cw + 2} y={y0} width={cw - 4} height={bh} rx={3} fill={k === TOP ? BLUE : "none"} fillOpacity={0.25} stroke="currentColor" />
          <text x={cx(k)} y={y0 + 19} textAnchor="middle" {...TEXT}>{k === 0 ? "pan" : Math.round(MILL.columns.x_um[k - 1]!)}</text>
          <rect x={left + k * cw + 9} y={base - (rate(k) / rMax) * hMax} width={cw - 18} height={(rate(k) / rMax) * hMax} fill={ORANGE} fillOpacity={0.55} />
          <text x={cx(k)} y={base - (rate(k) / rMax) * hMax - 4} textAnchor="middle" {...TEXT}>{g2(rate(k))}</text>
        </g>
      ))}
      <text x={left} y={y0 + bh + 15} {...SMALL}>classes, named by their lower sieve in µm</text>
      <line x1={left} x2={W - left} y1={base} y2={base} stroke={INK} />
      <text x={left} y={base + 18} {...TEXT}>selection function: specific rate of breakage, 1/min</text>
    </Figure>
  );
}

// ---- (d) the partition curve ---------------------------------------------------------------

export function PartitionFigure(): JSX.Element {
  const W = 620, lo = 3, hi = 100, f = frame(lo, hi, W, 26, 262), c = DECLARED.columns, k = DECLARED.kpis;
  const mm = c.x_um.map((x) => x / 1000), d = k.d50_um / 1000;
  const line = (y: readonly number[]): string => path(mm.map((x, i) => [f.x(x), f.y(y[i]!)] as const));
  return (
    <Figure id="partition" w={W} h={302}
      label={`Partition curve of a screen: fraction of each size class that leaves with the oversize, with a cut size of ${g3(d)} mm and a bypass of ${pct(k.bypass)} %`}
      legend={[{ text: "actual curve, with bypass", colour: BLUE }, { text: "corrected curve, bypass taken out", colour: ORANGE, dash: "6 4" }]}
      caption="A perfect screen would be a vertical step at the cut size. The slope of the curve is the misplaced material around the cut, and the level at the left is the bypass.">
      <PercentAxis f={f} ticks={[0, 0.25, 0.5, 0.75, 1]} label="fraction of the class that leaves with the oversize, %" />
      <SizeAxis f={f} lo={lo} hi={hi} label="size of the class, mm (logarithmic)" />
      <path data-line="corrected" d={line(c.partition_corrected)} fill="none" stroke={ORANGE} strokeWidth={1.8} strokeDasharray="6 4" />
      <path data-line="actual" d={line(c.partition_actual)} fill="none" stroke={BLUE} strokeWidth={2} />
      {mm.map((x, i) => <circle key={x} cx={f.x(x)} cy={f.y(c.partition_actual[i]!)} r={3} fill={BLUE} />)}
      <path d={path([[f.left, f.y(0.5)], [f.x(d), f.y(0.5)], [f.x(d), f.bottom]])} fill="none" stroke={TEAL} strokeWidth={1.3} strokeDasharray="5 3" />
      <text x={f.left + 8} y={f.y(0.5) - 6} fontSize={11} fill={TEAL}>cut size {g3(d)} mm: half of the class goes each way</text>
      <text x={f.left + 8} y={f.y(k.bypass) - 8} fontSize={11} fill={BLUE}>bypass {pct(k.bypass)} %</text>
    </Figure>
  );
}

// ---- (e) the closed circuit ----------------------------------------------------------------

export function CircuitFigure(): JSX.Element {
  const W = 760, H = 300, s = CIRCUIT.streams, y = 120;
  const arrow = (d: string, id: string, colour = "currentColor"): JSX.Element =>
    <path data-edge={id} d={d} fill="none" stroke={colour} strokeWidth={1.6} markerEnd="url(#psm-arrow)" />;
  const flow = (x: number, yy: number, n: keyof typeof s, name: string, anchor: "start" | "middle" = "middle"): JSX.Element => (
    <g data-flow={n} data-value={tph(s[n].kg_s)}>
      <text x={x} y={yy} textAnchor={anchor} {...TEXT} fontWeight={700}>{name}</text>
      <text x={x} y={yy + 14} textAnchor={anchor} {...TEXT}>{g4(tph(s[n].kg_s))} t/h</text>
      <text x={x} y={yy + 28} textAnchor={anchor} {...SMALL}>d80 {g3(s[n].d80_um)} µm</text>
    </g>
  );
  return (
    <Figure id="circuit" w={W} h={H}
      label={`Closed grinding circuit: fresh feed and returned oversize enter a ball mill, a classifier returns the coarse part and lets the fine part out; flows in tonnes per hour`}
      caption="The oversize goes round until it is fine enough. The mill receives several times the fresh feed, and every pass is a short one.">
      <defs>
        <marker id="psm-arrow" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L9,4.5 L0,9 z" fill="currentColor" /></marker>
        <pattern id="psm-balls" width="13" height="11" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="3.2" fill={INK} fillOpacity="0.5" /><circle cx="10.5" cy="9" r="2.6" fill={INK} fillOpacity="0.35" /></pattern>
      </defs>
      {/* fresh feed, junction, mill feed */}
      {arrow(`M8,${y} L112,${y}`, "fresh")}{flow(8, y - 42, "fresh", "fresh feed", "start")}
      <circle cx={118} cy={y} r={5} fill="none" stroke="currentColor" strokeWidth={1.6} />
      {arrow(`M124,${y} L262,${y}`, "millFeed")}{flow(192, y - 42, "millFeed", "mill feed")}
      {/* the mill: a drum with its two trunnions and its ball charge */}
      <rect x={264} y={y - 12} width={14} height={24} fill="none" stroke="currentColor" strokeWidth={1.6} />
      <rect x={278} y={y - 40} width={150} height={80} rx={8} fill="none" stroke="currentColor" strokeWidth={1.8} />
      <path d={`M279,${y + 8} L427,${y + 8} L427,${y + 32} Q427,${y + 39} 420,${y + 39} L286,${y + 39} Q279,${y + 39} 279,${y + 32} z`} fill="url(#psm-balls)" />
      <rect x={428} y={y - 12} width={14} height={24} fill="none" stroke="currentColor" strokeWidth={1.6} />
      <text x={353} y={y - 20} textAnchor="middle" {...TEXT} fontWeight={700}>ball mill</text>
      <text x={353} y={y - 4} textAnchor="middle" {...TEXT}>{g4(circuitPower())} kW on the shaft</text>
      {/* discharge */}
      {arrow(`M442,${y} L560,${y}`, "millDischarge")}{flow(502, y - 42, "millDischarge", "mill discharge")}
      {/* the classifier: a cone */}
      <path d={`M562,${y - 34} L640,${y - 34} L640,${y + 14} L608,${y + 66} L594,${y + 66} L562,${y + 14} z`} fill="none" stroke="currentColor" strokeWidth={1.8} />
      <text x={601} y={y - 12} textAnchor="middle" {...TEXT} fontWeight={700}>classifier</text>
      <text x={601} y={y + 4} textAnchor="middle" {...TEXT}>cut {g3(CIRCUIT.kpis.classifier.d50c_um)} µm</text>
      {arrow(`M640,${y - 20} L752,${y - 20}`, "product")}{flow(648, y - 62, "product", "product", "start")}
      {/* the return of the oversize */}
      {arrow(`M601,${y + 66} L601,${y + 116} L118,${y + 116} L118,${y + 7}`, "recycle")}
      {flow(353, y + 134, "recycle", "oversize returned to the mill")}
    </Figure>
  );
}
