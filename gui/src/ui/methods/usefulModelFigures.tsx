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
  usefulModelFigures -- the three figures of the chapter `useful-model`
  (BACKLOG C1031): the pumped line with the three terms of its pressure
  difference, the friction correlation split into theory and calibration, and
  the three estimates of the shaft power on one axis of motor sizes.  They
  compute pixel positions only; every value is handed in or read from
  usefulModelFacts.
\*---------------------------------------------------------------------------*/

import { DEFAULT_THEME, Box } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import { CURVE, DECLARED, MOTORS, SHIPPED, estimate, g3, kPa, m3h, motorsText, p3, type Point } from "./usefulModelFacts.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
/** One color for each kind of knowledge, the same in every figure and in the equation. */
//  resolved values, since the typesetter of the colored equation takes no CSS variable
const C = DEFAULT_THEME.colors;
export const THEORY = C.blue[7]!, FITTED = C.orange[8]!, RULED = C.cyan[8]!;
const SMALL = { fontSize: 13, fill: INK } as const;
const TEXT = { fontSize: 14, fill: "currentColor" } as const;

function Figure({ id, label, w, h, grow, caption, children }: { id: string; label: string; w: number; h: number; grow?: number; caption: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box data-figure={id} style={{ width: "100%", maxWidth: grow ? w * grow : w }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ display: "block" }} role="img" aria-label={label}>
        <title>{label}</title>
        {children}
      </svg>
      <Box style={{ fontSize: 12, color: INK, marginTop: 2 }}>{caption}</Box>
    </Box>
  );
}

// ---- (a) the line and the three terms ---------------------------------------------

/** Full scale of the pressure bar, kPa: above the largest difference the knob reaches. */
export const BAR_MAX = 60;
export function LineFigure({ p }: { p: Point }): JSX.Element {
  const W = 540, terms = [
    { key: "lift", name: `lift of ${DECLARED.dz} m`, v: p.pipe.dP_elevation, c: THEORY, o: 0.75 },
    { key: "friction", name: `friction along ${DECLARED.L} m of pipe`, v: p.pipe.dP_friction, c: FITTED, o: 0.8 },
    { key: "fittings", name: "two elbows and a valve", v: p.pipe.dP_fittings, c: FITTED, o: 0.4 },
  ];
  const x = (v: number): number => 20 + (v / BAR_MAX) * (W - 40);
  let at = 0;
  const segs = terms.map((t) => { const s = { ...t, from: at }; at += kPa(t.v); return s; });
  const PIPE = { stroke: "currentColor", strokeWidth: 5, fill: "none", strokeLinejoin: "round" } as const;
  return (
    <Figure id="line" w={W} h={318}
      label={`Water pumped to a tank ${DECLARED.dz} m higher: the lift takes ${p3(kPa(p.pipe.dP_elevation))} kPa, friction ${p3(kPa(p.pipe.dP_friction))} kPa and the fittings ${p3(kPa(p.pipe.dP_fittings))} kPa`}
      caption="Blue: known from theory and the density of water. Orange: contains numbers fitted to measurements. The drawing is schematic.">
      {/* tanks: open, water in light blue */}
      <rect x={20} y={164} width={92} height={42} fill={THEORY} fillOpacity={0.15} />
      <path d="M20,146 V206 H112 V146" fill="none" stroke="currentColor" strokeWidth={1.5} />
      <rect x={392} y={54} width={92} height={36} fill={THEORY} fillOpacity={0.15} />
      <path d="M392,36 V90 H484 V36" fill="none" stroke="currentColor" strokeWidth={1.5} />
      <path d="M112,192 H146 M174,192 H356 V74 H392" {...PIPE} />
      <circle cx={160} cy={192} r={15} fill="var(--mantine-color-body)" stroke="currentColor" strokeWidth={2} />
      <path d="M153,183 L172,192 L153,201 Z" fill="currentColor" />
      <text x={160} y={224} textAnchor="middle" {...TEXT}>pump</text>
      <path d="M252,182 L276,202 V182 L252,202 Z" fill={FITTED} fillOpacity={0.4} stroke={FITTED} strokeWidth={1.5} />
      <text x={264} y={224} textAnchor="middle" {...TEXT}>valve</text>
      <circle cx={356} cy={192} r={6} fill={FITTED} fillOpacity={0.5} stroke={FITTED} /><circle cx={356} cy={74} r={6} fill={FITTED} fillOpacity={0.5} stroke={FITTED} />
      <text x={66} y={138} textAnchor="middle" {...TEXT}>open tank</text>
      <text x={438} y={28} textAnchor="middle" {...TEXT}>open tank</text>
      <text x={374} y={196} {...TEXT}>{m3h(estimate(p).Q).toFixed(1)} m³/h at {p.pipe.velocity.toFixed(2)} m/s</text>
      {/* the lift, between the two free surfaces */}
      <path d="M112,164 H128 M136,164 H346 M366,164 H512 M484,54 H512" stroke={THEORY} strokeWidth={1} strokeDasharray="4 3" fill="none" />
      <path d="M504,60 V158 M500,66 L504,56 L508,66 M500,152 L504,162 L508,152" stroke={THEORY} strokeWidth={1.5} fill="none" />
      <text x={496} y={122} textAnchor="end" fontSize={14} fill={THEORY}>lift {DECLARED.dz} m</text>
      {/* the pressure difference, term by term */}
      <text x={20} y={250} {...TEXT}>Pressure difference the pump supplies: {p3(kPa(p.pipe.deltaP))} kPa</text>
      {segs.map((s) => <rect key={s.key} data-term={s.key} x={x(s.from)} y={258} width={x(s.from + kPa(s.v)) - x(s.from)} height={20} fill={s.c} fillOpacity={s.o} stroke="var(--mantine-color-body)" />)}
      <line x1={x(0)} x2={x(BAR_MAX)} y1={282} y2={282} stroke={INK} />
      {niceTicks(0, BAR_MAX, 6).map((v) => <g key={v}><line x1={x(v)} x2={x(v)} y1={282} y2={287} stroke={INK} />
        <text x={x(v)} y={300} textAnchor={v === BAR_MAX ? "end" : "middle"} {...SMALL}>{v === BAR_MAX ? `${v} kPa` : v}</text></g>)}
    </Figure>
  );
}
/** The key of the bar, as text beside its swatches. */
export function LineKey({ p }: { p: Point }): JSX.Element {
  const row = (name: string, v: number, c: string, o: number): JSX.Element => (
    <span key={name} style={{ whiteSpace: "nowrap" }}><span style={{ display: "inline-block", width: 12, height: 12, background: c, opacity: o, marginRight: 5, verticalAlign: "-1px" }} />{name}: {p3(kPa(v))} kPa</span>
  );
  return (
    <Box style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", fontSize: 13 }} data-line-key="">
      {row(`lift of ${DECLARED.dz} m`, p.pipe.dP_elevation, THEORY, 0.75)}
      {row(`friction along ${DECLARED.L} m of pipe`, p.pipe.dP_friction, FITTED, 0.8)}
      {row("two elbows and a valve", p.pipe.dP_fittings, FITTED, 0.4)}
    </Box>
  );
}

// ---- (b) theory and calibration in one correlation ----------------------------------

export function CorrelationFigure(): JSX.Element {
  const W = 540, H = 330, L = 50, R = W - 14, T = 14, B = 272, fLo = 0.01, fHi = 1;
  const x = (re: number): number => L + ((Math.log10(re) - 2) / 6) * (R - L);
  const y = (f: number): number => B - (Math.log10(f / fLo) / Math.log10(fHi / fLo)) * (B - T);
  const pts = CURVE.Re.map((re, i) => ({ re, f: CURVE.f[i]!, fl: CURVE.fLaminar[i]! }));
  const line = (q: readonly { re: number; v: number }[]): string => q.map((s, i) => `${i ? "L" : "M"}${x(s.re).toFixed(1)},${y(s.v).toFixed(1)}`).join(" ");
  const lam = pts.filter((s) => s.re < 2300).map((s) => ({ re: s.re, v: s.fl }));
  const joined = pts.filter((s) => s.re >= 1900 && s.re <= 4200).map((s) => ({ re: s.re, v: s.f }));
  const turb = pts.filter((s) => s.re >= 3900).map((s) => ({ re: s.re, v: s.f }));
  const level = pts[pts.length - 1]!.f, re0 = SHIPPED.pipe.reynolds, f0 = SHIPPED.pipe.frictionFactor;
  return (
    <Figure id="correlation" w={W} h={H}
      label="Friction factor against Reynolds number: the laminar law comes from theory, the turbulent curve is calibrated, and at high Reynolds number theory says that the curve becomes level"
      caption={`Friction factor of a pipe with the relative roughness of the line. Both axes are logarithmic. In the gray band, between Reynolds numbers of 2300 and 4000, the curve only joins its two sides.`}>
      <rect x={x(2300)} y={T} width={x(4000) - x(2300)} height={B - T} fill={INK} fillOpacity={0.15} />
      {[0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1].map((v) => <g key={v}><line x1={L} x2={R} y1={y(v)} y2={y(v)} stroke={GRID} strokeDasharray="2 4" /><text x={L - 6} y={y(v) + 4} textAnchor="end" {...SMALL}>{v}</text></g>)}
      {[2, 3, 4, 5, 6, 7, 8].map((d) => <g key={d}><line x1={x(10 ** d)} x2={x(10 ** d)} y1={B} y2={B + 5} stroke={INK} /><text x={x(10 ** d)} y={B + 20} textAnchor="middle" {...SMALL}>10<tspan dy={-5} fontSize={9}>{d}</tspan></text></g>)}
      <line x1={L} x2={R} y1={B} y2={B} stroke={INK} /><line x1={L} x2={L} y1={T} y2={B} stroke={INK} />
      <text x={(L + R) / 2} y={B + 42} textAnchor="middle" {...SMALL}>Reynolds number</text>
      <path d={line(joined)} fill="none" stroke={INK} strokeWidth={2} />
      <line x1={x(4000)} x2={R} y1={y(level)} y2={y(level)} stroke={THEORY} strokeWidth={1.5} strokeDasharray="6 4" />
      <path data-part="calibrated" d={line(turb)} fill="none" stroke={FITTED} strokeWidth={2.5} />
      <path data-part="theory" d={line(lam)} fill="none" stroke={THEORY} strokeWidth={2.5} />
      <circle cx={x(re0)} cy={y(f0)} r={4.5} fill="currentColor" />
      <text x={x(4700)} y={y(0.27)} fontSize={14} fill={THEORY}>theory: 64 / Reynolds number, nothing calibrated</text>
      <text x={x(4700)} y={y(0.066)} fontSize={14} fill={FITTED}>calibrated: where the curve runs and how it bends</text>
      <text x={x(re0) - 4} y={y(0.0255)} {...TEXT}>the line of this chapter</text>
      <text x={R} y={y(0.0122)} textAnchor="end" fontSize={14} fill={THEORY}>theory: it becomes level; the height is measured</text>
    </Figure>
  );
}

// ---- (c) three estimates on the axis of motor sizes ----------------------------------

export function MotorFigure({ p }: { p: Point }): JSX.Element {
  const W = 440, L = 8, R = W - 8, lo = 0.11, hi = 2.4, e = estimate(p);
  const x = (v: number): number => L + (Math.log(Math.min(Math.max(v, lo), hi) / lo) / Math.log(hi / lo)) * (R - L);
  const sizes = MOTORS.filter((m) => m >= lo && m <= hi);
  const lanes = [
    { key: "law", c: THEORY, name: "Law", text: `${p3(e.law)} kW or more; motor of ${e.motors.law} kW or larger`, low: e.law, high: hi, chosen: [] as readonly number[] },
    { key: "rule", c: RULED, name: "Rule of thumb", text: `${p3(e.rule.low)} to ${p3(e.rule.high)} kW; motor of ${motorsText(e.motors.rule)} kW`, low: e.rule.low, high: e.rule.high, chosen: e.motors.rule },
    { key: "semi", c: FITTED, name: "Correlations", text: `${p3(e.semi.low)} to ${p3(e.semi.high)} kW; motor of ${motorsText(e.motors.semi)} kW`, low: e.semi.low, high: e.semi.high, chosen: e.motors.semi },
  ];
  const H = 262, top = (i: number): number => 24 + i * 62, axis = 208;
  return (
    <Figure id="motor" w={W} h={H} grow={1.3} label={`Shaft power of the pump at ${g3(m3h(e.Q))} m³/h by three kinds of knowledge: ${lanes.map((l) => `${l.name}, ${l.text}`).join("; ")}`}
      caption="Thin lines are the motor sizes on sale; a thick line is a motor that the estimate asks for. The colored bar is the estimate with its margin; a white dot marks the central value. The power axis is logarithmic.">
      {lanes.map((l, i) => (
        <g key={l.key} data-lane={l.key}>
          <text x={L} y={top(i) - 7} fontSize={12.5} fill="currentColor"><tspan fontWeight={700} fill={l.c}>{l.name}: </tspan>{l.text}</text>
          <rect x={L} y={top(i)} width={R - L} height={30} fill="none" stroke={GRID} />
          {sizes.map((m) => <line key={m} x1={x(m)} x2={x(m)} y1={top(i)} y2={top(i) + 30} stroke={GRID} strokeWidth={1.2} />)}
          {l.key === "law"
            ? <g><rect x={x(l.low)} y={top(i) + 9} width={R - x(l.low)} height={12} fill={l.c} fillOpacity={0.18} /><line x1={x(l.low)} x2={x(l.low)} y1={top(i) + 4} y2={top(i) + 26} stroke={l.c} strokeWidth={3} /></g>
            : <rect x={x(l.low)} y={top(i) + 9} width={Math.max(2, x(l.high) - x(l.low))} height={12} fill={l.c} fillOpacity={0.75} />}
          {l.chosen.map((m) => <line key={m} data-motor={m} x1={x(m)} x2={x(m)} y1={top(i)} y2={top(i) + 30} stroke="currentColor" strokeWidth={3.5} />)}
          {l.key === "semi" && <circle cx={x(e.semi.mid)} cy={top(i) + 15} r={3} fill="white" />}
        </g>
      ))}
      <line x1={L} x2={R} y1={axis - 14} y2={axis - 14} stroke={INK} />
      {sizes.map((m, i) => <g key={m}><line x1={x(m)} x2={x(m)} y1={axis - 14} y2={axis - (i % 2 ? -5 : 9)} stroke={INK} /><text x={x(m) - (m === 0.37 ? 4 : 0)} y={axis + (i % 2 ? 19 : 4)} textAnchor="middle" {...SMALL}>{m}</text></g>)}
      <text x={(L + R) / 2} y={axis + 40} textAnchor="middle" {...SMALL}>shaft power and motor sizes, kW</text>
    </Figure>
  );
}
