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
  calorimetryFigures -- the drawings of the chapter `calorimetry` (BACKLOG
  C1040), plain SVG on the shared marks.  Each length is a quantity of
  calorimetryFacts.ts; the six water molecules are a counting diagram.
\*---------------------------------------------------------------------------*/

import {
  AMMONIA, AMMONIA_ROWS, BENZOIC, BENZOIC_TABLE, BOILING, CYCLOPROPANE, GASES, HYDROGENATION, MIXING, MIX_CURVE, NEUTRAL, PARKER, PLAIN_MEAN,
  PRODUCTS_FORMATION, R, RINGS, SOLVENT_ROWS, STABILITY, TEMPS, T_UNITY, cpOf, f, idealSolubility, motions,
} from "./calorimetryFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end" }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end" }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;

// ---- 1. the motions of a molecule -----------------------------------------------------------------------

export function MotionsFigure({ temp }: { temp: number }): JSX.Element {
  const X = scale(0, 22, 42, 356), h = 22, row = 38, y0 = 26;
  return (
    <Frame id="motions" caption={`Heat capacity at ${temp} K in units of R, as the sum of the motions that take up the heat.  The dashed outline is the part of the vibrations that is still; bar and outline together are the full sum.  The number is the length of the solid bar.`}>
      <svg viewBox="0 0 396 284" style={wide(540)} role="img" aria-label={`Six gases at ${temp} K: the bar of each heat capacity divided into translation, expansion, rotation and vibration, with the still vibrations outlined`}>
        {GASES.map((s, i) => {
          const m = motions(s, temp), y = y0 + i * row, a = [1.5, 1, m.rotation, m.awake], c = [HEAT, REJECT, COLD, FLOW];
          let at = 0;
          return (
            <g key={s.id} data-gas={s.id}>
              <T x={36} y={y + 15} anchor="end" bold>{s.name}</T>
              {a.map((v, k) => { const x = X(at); at += v; return v > 0.001 ? <rect key={c[k]} x={x} y={y} width={X(at) - x} height={h} fill={c[k]} stroke={PAPER} strokeWidth={0.8} /> : null; })}
              {m.asleep > 0.02 && <rect x={X(at)} y={y + 0.5} width={X(m.limit) - X(at)} height={h - 1} fill="none" stroke={FLOW} strokeDasharray="4 3" />}
              <T x={X(Math.max(at, m.limit)) + 6} y={y + 15} anchor="start">{f(m.cpR, 2)}</T>
            </g>
          );
        })}
        {[0, 5, 10, 15, 20].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={254} y2={258} stroke={INK} /><T x={X(v)} y={270}>{v}</T></g>)}
        <line x1={X(0)} x2={X(22)} y1={254} y2={254} stroke={INK} /><T x={X(22)} y={282} anchor="end" fill={DIM}>Cp / R</T>
      </svg>
      <Key items={[{ color: HEAT, name: "translation, 3/2" }, { color: REJECT, name: "work of expansion, 1" }, { color: COLD, name: "rotation, 1 or 3/2" }, { color: FLOW, name: "vibrations that are awake" }]} />
    </Frame>
  );
}

export function CpFigure(): JSX.Element {
  const X = scale(300, 1000, 44, 340), Y = scale(0, 16, 270, 24);
  return (
    <Frame id="cp-curves" caption="Heat capacity of the six gases against temperature.  An atom has nothing to wake; the more atoms a molecule has, the more vibrations wait.">
      <svg viewBox="0 0 384 310" style={wide(520)} role="img" aria-label="Heat capacity over R against temperature for argon, nitrogen, carbon dioxide, water, methane and ethane">
        <Axes x0={44} x1={340} y0={270} y1={24} X={X} Y={Y} xt={[400, 600, 800, 1000]} yt={[0, 2.5, 5, 7.5, 10, 12.5, 15]} xname="temperature, K" yname="Cp / R" />
        {GASES.map((s) => {
          const p = TEMPS.map((t, i): Pt => [X(t), Y(cpOf(s.id)[i]! / R)]), c = s.shape === "atom" ? REJECT : s.shape === "linear" ? COLD : HEAT;
          return <g key={s.id} data-curve={s.id}><path d={line(p)} fill="none" stroke={c} strokeWidth={2.2} /><T x={345} y={p[p.length - 1]![1] + 4} anchor="start" fill={c} bold>{s.name}</T></g>;
        })}
      </svg>
      <Key items={[{ color: REJECT, name: "single atom" }, { color: COLD, name: "straight molecule" }, { color: HEAT, name: "bent or branched molecule" }]} />
    </Frame>
  );
}

// ---- 2. entropy as an area -------------------------------------------------------------------------------

export function EntropyFigure(): JSX.Element {
  const rows = BENZOIC_TABLE, solid = rows.filter((r, i) => r[0] < BENZOIC.Tt || i === rows.findIndex((q) => q[0] === BENZOIC.Tt)), liquid = rows.slice(solid.length);
  const X = scale(0, 420, 40, 320), Y = scale(0, 1, 230, 24), S = scale(0, 300, 230, 24);
  const c = (rs: typeof rows): Pt[] => rs.map((r) => [X(r[0]), Y(r[1] / r[0])]);
  const s = (rs: typeof rows): Pt[] => rs.map((r) => [X(r[0]), S(r[2])]);
  const cold = solid.filter((r) => r[0] <= BENZOIC.T), a = solid[solid.length - 1]!, b = liquid[0]!;
  return (
    <Frame id="entropy-area" caption={`Benzoic acid, measured from 14 to 410 K.  The shaded area up to ${BENZOIC.T} K is the entropy of the crystal at that temperature; on the right the same area is added up.  At the melting point the temperature waits while the heat of fusion enters.`}>
      <Panels>
        <svg viewBox="0 0 340 272" style={wide(420)} role="img" aria-label="Heat capacity over temperature of benzoic acid against temperature, the area shaded up to room temperature">
          <path d={`${line([[X(0), Y(0)], ...c(cold)])}L${X(BENZOIC.T)},${Y(0)}Z`} fill={HEAT} opacity={0.3} />
          <Axes x0={40} x1={320} y0={230} y1={24} X={X} Y={Y} xt={[0, 100, 200, 300, 400]} yt={[0, 0.2, 0.4, 0.6, 0.8, 1]} xname="temperature, K" yname="C / T, J/(mol K²)" />
          <path d={line([[X(0), Y(0)], ...c(solid)])} fill="none" stroke={HEAT} strokeWidth={2} /><path d={line(c(liquid))} fill="none" stroke={COLD} strokeWidth={2.4} />
          <T x={X(155)} y={Y(0.25)}>area = s = {BENZOIC.S}</T><T x={X(155)} y={Y(0.25) + 15}>J/(mol K)</T><L x={X(392)} y={Y(0.72)} anchor="end" fill={COLD}>liquid</L>
        </svg>
        <svg viewBox="0 0 340 272" style={wide(420)} role="img" aria-label="Entropy of benzoic acid against temperature, with the jump at the melting point">
          <Axes x0={40} x1={320} y0={230} y1={24} X={X} Y={S} xt={[0, 100, 200, 300, 400]} yt={[0, 100, 200, 300]} xname="temperature, K" yname="s, J/(mol K)" />
          <path d={line([[X(0), S(0)], ...s(solid)])} fill="none" stroke={HEAT} strokeWidth={2} /><path d={line(s(liquid))} fill="none" stroke={COLD} strokeWidth={2.4} />
          <line x1={X(a[0])} x2={X(b[0])} y1={S(a[2])} y2={S(b[2])} stroke={LOSS} strokeWidth={2.6} />
          <L x={X(385)} y={S(248)} anchor="end" fill={LOSS}>fusion, {f(b[2] - a[2])}</L>
          <circle cx={X(BENZOIC.T)} cy={S(BENZOIC.S)} r={3.6} fill={INK} /><L x={X(290)} y={S(178)} anchor="end">{BENZOIC.S} at {BENZOIC.T} K</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 3. six ways to place two hydrogens -----------------------------------------------------------------------

const WAYS: readonly (readonly [number, number])[] = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
const DIRS: readonly Pt[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export function IceFigure(): JSX.Element {
  return (
    <Frame id="ice-ways" caption="Six ways for one water molecule (center) to point its two hydrogen atoms (filled) at two of its four neighbors.  On the other two lines the hydrogen must come from the neighbor (open).  The drawing is flat; in ice the four directions are those of a tetrahedron.">
      <svg viewBox="0 0 520 106" style={{ ...wide(700), minWidth: 0 }} role="img" aria-label="Six drawings of an oxygen atom with four neighbors, each with two of the four hydrogen atoms near the center">
        {WAYS.map((w, i) => {
          const cx = 46 + i * 86, cy = 50;
          return (
            <g key={w.join("")} data-way={i}>
              {DIRS.map(([dx, dy], k) => {
                const near = w.includes(k), d = near ? 14 : 24;
                return <g key={k}><line x1={cx} y1={cy} x2={cx + 36 * dx} y2={cy + 36 * dy} stroke={DIM} strokeWidth={1} />
                  <circle cx={cx + 36 * dx} cy={cy + 36 * dy} r={5} fill={PAPER} stroke={LOSS} strokeWidth={1.4} />
                  <circle cx={cx + d * dx} cy={cy + d * dy} r={3.8} fill={near ? COLD : PAPER} stroke={COLD} strokeWidth={1.3} /></g>;
              })}
              <circle cx={cx} cy={cy} r={8} fill={LOSS} />
            </g>
          );
        })}
      </svg>
      <Key items={[{ color: LOSS, name: "oxygen" }, { color: COLD, name: "hydrogen of the molecule" }]} />
    </Frame>
  );
}

// ---- 4. two roads to the same products -----------------------------------------------------------------------------

export function CycleFigure(): JSX.Element {
  const Y = scale(100, -2100, 34, 262), top = Y(CYCLOPROPANE.dHf), zero = Y(0), low = Y(PRODUCTS_FORMATION);
  return (
    <Frame id="combustion-cycle" caption="Two roads from the elements to carbon dioxide and water, drawn to scale.  The small step at the top is the enthalpy of formation: the difference between the two long arrows.">
      <svg viewBox="0 0 420 290" style={wide(540)} role="img" aria-label="Enthalpy levels of the elements, of cyclopropane with oxygen, and of the products of combustion">
        <line x1={16} x2={170} y1={zero} y2={zero} stroke={INK} strokeWidth={2} /><line x1={250} x2={404} y1={top} y2={top} stroke={INK} strokeWidth={2} /><line x1={16} x2={404} y1={low} y2={low} stroke={INK} strokeWidth={2} />
        <line x1={170} x2={250} y1={zero} y2={zero} stroke={DIM} strokeDasharray="3 3" /><line x1={170} x2={250} y1={top} y2={top} stroke={DIM} strokeDasharray="3 3" />
        <T x={93} y={zero + 16}>3 C + 3 H₂ + 4½ O₂</T><T x={327} y={top - 8}>cyclopropane + 4½ O₂</T><T x={210} y={low + 17}>3 CO₂ + 3 H₂O (liquid)</T>
        <Thin from={[56, zero + 24]} to={[56, low - 1]} color={COLD} width={2} /><Thin from={[368, top + 2]} to={[368, low - 1]} color={HEAT} width={2} />
        <T x={64} y={150} anchor="start" fill={COLD}>burn the elements</T><T x={64} y={166} anchor="start" fill={COLD}>{f(PRODUCTS_FORMATION, 2)} kJ/mol</T>
        <T x={360} y={150} anchor="end" fill={HEAT}>burn the compound</T><T x={360} y={166} anchor="end" fill={HEAT}>{f(-CYCLOPROPANE.burn, 2)} kJ/mol, measured</T>
        <T x={210} y={zero + 16} fill={LOSS} bold>+{f(CYCLOPROPANE.dHf)}</T><T x={210} y={zero + 31} fill={LOSS}>formation</T><rect x={206} y={top} width={8} height={zero - top} fill={LOSS} />
      </svg>
    </Frame>
  );
}

// ---- 5. strain and stabilization ----------------------------------------------------------------------------------------

const ngon = (n: number, cx: number, cy: number, r: number): string =>
  Array.from({ length: n }, (_, k) => { const a = -Math.PI / 2 + (n % 2 ? 0 : Math.PI / n) + 2 * Math.PI * k / n; return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
export function StrainFigure(): JSX.Element {
  const Y = scale(-10, 130, 204, 24);
  return (
    <Frame id="ring-strain" caption="Heat that a ring gives off when its CH₂ groups pass to open chains.  Under each bar, the ring and the inner angle of the flat polygon; four bonds around a carbon prefer 109.5°.">
      <svg viewBox="0 0 376 286" style={wide(510)} role="img" aria-label="Strain energy of the rings of three, four, five and six carbon atoms">
        <Axes x0={44} x1={368} y0={204} y1={24} X={(v) => v} Y={Y} xt={[]} yt={[0, 25, 50, 75, 100, 125]} yname="strain energy, kJ/mol" />
        {RINGS.map((r, i) => {
          const x = 86 + i * 80, top = Math.min(Y(r.strain), Y(0)), h = Math.abs(Y(r.strain) - Y(0));
          return (
            <g key={r.n} data-ring={r.n}>
              <rect x={x - 22} y={top} width={44} height={h} fill={r.strain > 0 ? LOSS : COLD} />
              <L x={x} y={top - 6} anchor="middle">{f(r.strain)}</L>
              <polygon points={ngon(r.n, x, 229, 14)} fill="none" stroke={INK} strokeWidth={1.8} />
              <T x={x} y={262}>{r.name}</T><T x={x} y={277} fill={DIM}>{180 - 360 / r.n}°</T>
            </g>
          );
        })}
        <line x1={44} x2={368} y1={Y(0)} y2={Y(0)} stroke={INK} />
      </svg>
    </Frame>
  );
}

export function BenzeneFigure(): JSX.Element {
  const q = HYDROGENATION, Y = scale(0, 380, 262, 26), ene = q.ene, col = (x: number, w: number, y0: number, y1: number, c: string, key: string): JSX.Element =>
    <rect key={key} x={x} y={Y(y1)} width={w} height={Y(y0) - Y(y1)} fill={c} stroke={PAPER} />;
  return (
    <Frame id="benzene" caption={`Measured heats given off at 355 K when hydrogen is added, all ending at cyclohexane.  Benzene starts ${f(STABILITY.measured)} kJ/mol below the level that three separate double bonds would have.`}>
      <svg viewBox="0 0 346 292" style={wide(470)} role="img" aria-label="Heat of hydrogenation of cyclohexene, three times that heat, and the heat of benzene">
        <Axes x0={44} x1={338} y0={262} y1={26} X={(v) => v} Y={Y} xt={[]} yt={[0, 100, 200, 300]} yname="heat given off, kJ/mol" />
        {col(60, 62, 0, ene, HEAT, "one")}{[0, 1, 2].map((k) => col(157, 62, k * ene, (k + 1) * ene, HEAT, `t${k}`))}{col(254, 62, 0, q.benzene, FLOW, "b")}
        <rect x={254.5} y={Y(3 * ene)} width={61} height={Y(q.benzene) - Y(3 * ene)} fill="none" stroke={LOSS} strokeDasharray="4 3" />
        <line x1={219} x2={254} y1={Y(3 * ene)} y2={Y(3 * ene)} stroke={DIM} strokeDasharray="3 3" />
        <T x={285} y={(Y(q.benzene) + Y(3 * ene)) / 2} fill={LOSS} bold>{f(STABILITY.measured)}</T><T x={285} y={(Y(q.benzene) + Y(3 * ene)) / 2 + 15} fill={LOSS}>less</T>
        <L x={91} y={Y(ene) - 6} anchor="middle">{q.ene}</L><L x={188} y={Y(3 * ene) - 6} anchor="middle">{f(3 * q.ene)}</L><T x={285} y={Y(q.benzene) + 18} fill={PAPER} bold>{q.benzene}</T>
        <T x={91} y={279}>cyclohexene</T><T x={188} y={279}>three times</T><T x={285} y={279}>benzene</T>
      </svg>
    </Frame>
  );
}

// ---- 6. ideal solubility --------------------------------------------------------------------------------------------------

const SOLVENT_COLOR = [REJECT, HEAT, WORK, FLOW] as const;
export function SolubilityFigure(): JSX.Element {
  const X = scale(275, 400, 48, 368), Y = (x: number): number => 262 - (262 - 24) * (Math.log10(x) + 3) / 3;
  const curve = Array.from({ length: 41 }, (_, i): Pt => { const t = 275 + (BENZOIC.Tt - 275) * i / 40; return [X(t), Y(idealSolubility(t))]; });
  return (
    <Frame id="ideal-solubility" caption="Solubility of benzoic acid.  The line is computed from the heat of fusion and the melting point alone and ends at the pure melt; the points are measured.  Each division of the vertical scale is a factor of ten.">
      <svg viewBox="0 0 384 302" style={wide(520)} role="img" aria-label="Ideal solubility of benzoic acid against temperature with the measured solubilities in four solvents">
        {[0.001, 0.01, 0.1, 1].map((v) => <g key={v}><line x1={48} x2={368} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.3} /><T x={42} y={Y(v) + 4} anchor="end">{v}</T></g>)}
        {[280, 300, 320, 340, 360, 380, 400].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={262} y2={266} stroke={INK} /><T x={X(v)} y={279}>{v}</T></g>)}
        <line x1={48} x2={368} y1={262} y2={262} stroke={INK} /><line x1={48} x2={48} y1={262} y2={24} stroke={INK} />
        <T x={20} y={14} anchor="start" fill={DIM}>mole fraction in the saturated solution</T><T x={368} y={296} anchor="end" fill={DIM}>temperature, K</T>
        <path d={line(curve)} fill="none" stroke={INK} strokeWidth={2} />
        {SOLVENT_ROWS.map((s, i) => <g key={s.id} data-solvent={s.id}>{s.points.map((p) => <circle key={p.T} cx={X(p.T)} cy={Y(p.x1)} r={3} fill={SOLVENT_COLOR[i]} />)}</g>)}
        <circle cx={X(BENZOIC.Tt)} cy={Y(1)} r={4.5} fill={PAPER} stroke={INK} strokeWidth={1.6} /><L x={X(398)} y={Y(1) + 32} anchor="end">pure melt</L>
        <L x={X(352)} y={Y(idealSolubility(352)) + 24}>ideal solution</L>
      </svg>
      <Key items={SOLVENT_ROWS.map((s, i) => ({ color: SOLVENT_COLOR[i]!, name: s.label }))} />
    </Frame>
  );
}

// ---- 7. entropy of vaporization --------------------------------------------------------------------------------------------

export function VaporFigure(): JSX.Element {
  const X = scale(0, 120, 78, 330), row = 24;
  const color = (id: string): string => (id === "aceticAcid" ? WORK : ["NH3", "water", "methanol", "ethanol"].includes(id) ? COLD : REJECT);
  return (
    <Frame id="vaporization-entropy" caption={`Heat of vaporization over boiling temperature at 1 atm.  The dashed line is the mean of the five liquids at the top, ${f(PLAIN_MEAN)} J/(mol K).`}>
      <svg viewBox="0 0 352 296" style={wide(480)} role="img" aria-label="Entropy of vaporization of ten liquids at their boiling points">
        {BOILING.map((b, i) => <g key={b.liquid} data-liquid={b.liquid}><T x={72} y={26 + i * row} anchor="end">{b.name}</T>
          <rect x={X(0)} y={13 + i * row} width={X(b.dS) - X(0)} height={17} fill={color(b.liquid)} /></g>)}
        <line x1={X(PLAIN_MEAN)} x2={X(PLAIN_MEAN)} y1={6} y2={254} stroke={INK} strokeDasharray="5 4" />
        {BOILING.map((b, i) => <L key={b.liquid} x={X(b.liquid === "aceticAcid" ? b.dS : Math.max(b.dS, PLAIN_MEAN)) + 5} y={26 + i * row}>{f(b.dS)}</L>)}
        <line x1={X(0)} x2={X(120)} y1={254} y2={254} stroke={INK} />{[0, 20, 40, 60, 80, 100, 120].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={254} y2={258} stroke={INK} /><T x={X(v)} y={271}>{v}</T></g>)}
        <T x={X(120)} y={289} anchor="end" fill={DIM}>entropy of vaporization, J/(mol K)</T>
      </svg>
      <Key items={[{ color: REJECT, name: "no hydrogen bonds" }, { color: COLD, name: "hydrogen bonds in the liquid" }, { color: WORK, name: "pairs in the vapor" }]} />
    </Frame>
  );
}

// ---- 8. the slope of g^E/RT --------------------------------------------------------------------------------------------------

export function MixingFigure(): JSX.Element {
  const X = scale(290, 390, 46, 320), G = scale(0.27, 0.3, 218, 24), H = scale(-600, 700, 218, 24), top = MIX_CURVE.reduce((a, b) => (b.gE_RT > a.gE_RT ? b : a));
  return (
    <Frame id="mixing" caption="Equal amounts of ethanol and water.  Left, the quantity that fixes the activity coefficients; right, the heat absorbed on mixing, which is its slope with the sign changed.  The maximum on the left stands at the zero on the right.  Points: measured heats, at mole fractions of ethanol from 0.48 to 0.55.">
      <Panels>
        <svg viewBox="0 0 340 260" style={wide(420)} role="img" aria-label="Excess Gibbs energy over RT against temperature, with a maximum">
          <Axes x0={46} x1={320} y0={218} y1={24} X={X} Y={G} xt={[300, 320, 340, 360, 380]} yt={[0.27, 0.28, 0.29, 0.3]} xname="temperature, K" yname="gᴱ / RT" />
          <path d={line(MIX_CURVE.map((m): Pt => [X(m.T), G(m.gE_RT)]))} fill="none" stroke={WORK} strokeWidth={2.4} />
          <line x1={X(top.T)} x2={X(top.T)} y1={G(top.gE_RT)} y2={218} stroke={DIM} strokeDasharray="4 3" />
          <L x={X(top.T) + 5} y={196} fill={DIM}>flat: no heat</L>
          <L x={X(298)} y={G(0.2805)}>rises: heat</L><L x={X(298)} y={G(0.2805) + 14}>is given off</L><L x={X(357)} y={G(0.2965)}>falls: heat</L><L x={X(357)} y={G(0.2965) + 14}>is absorbed</L>
        </svg>
        <svg viewBox="0 0 340 260" style={wide(420)} role="img" aria-label="Heat of mixing against temperature, negative below about 330 K and positive above">
          <Axes x0={46} x1={320} y0={218} y1={24} X={X} Y={H} xt={[300, 320, 340, 360, 380]} yt={[-600, -300, 0, 300, 600]} xname="temperature, K" yname="heat of mixing, J/mol" />
          <line x1={46} x2={320} y1={H(0)} y2={H(0)} stroke={INK} strokeWidth={1.2} /><line x1={X(top.T)} x2={X(top.T)} y1={24} y2={218} stroke={DIM} strokeDasharray="4 3" />
          <path d={line(MIX_CURVE.map((m): Pt => [X(m.T), H(m.hE)]))} fill="none" stroke={WORK} strokeWidth={2.4} />
          {MIXING.map((m) => <circle key={m.T} cx={X(m.T)} cy={H(m.measured)} r={4} fill={HEAT} stroke={PAPER} />)}
        </svg>
      </Panels>
      <Key items={[{ color: WORK, name: "engine, NRTL" }, { color: HEAT, name: "calorimeter" }]} />
    </Frame>
  );
}

// ---- 9. neutralization -----------------------------------------------------------------------------------------------------------

export function NeutralFigure(): JSX.Element {
  const X = scale(0, 65, 118, 344), rows = [
    { name: "strong + strong", sub: "HCl + NaOH", v: NEUTRAL[0]!.heat, c: HEAT }, { name: "weak acid", sub: "acetic acid + NaOH", v: NEUTRAL[1]!.heat, c: FLOW }, { name: "weak base", sub: "HCl + NH₃", v: NEUTRAL[2]!.heat, c: COLD }];
  return (
    <Frame id="neutralization" caption="Heat given off per mole neutralized at 298.15 K, in water 1000 times the solute.  The dashed line is the measured heat of ionization of water at infinite dilution.">
      <svg viewBox="0 0 364 196" style={wide(500)} role="img" aria-label="Heat of neutralization of three pairs of acid and base beside the measured heat of ionization of water">
        {rows.map((r, i) => <g key={r.sub} data-pair={r.sub}><T x={112} y={24 + i * 44} anchor="end" bold>{r.name}</T><T x={112} y={38 + i * 44} anchor="end" fill={DIM}>{r.sub}</T>
          <rect x={X(0)} y={12 + i * 44} width={X(r.v) - X(0)} height={30} fill={r.c} /><L x={X(Math.max(r.v, PARKER)) + 7} y={31 + i * 44}>{f(r.v)}</L></g>)}
        <line x1={X(PARKER)} x2={X(PARKER)} y1={4} y2={146} stroke={INK} strokeDasharray="5 4" />
        <line x1={X(0)} x2={X(65)} y1={146} y2={146} stroke={INK} />{[0, 10, 20, 30, 40, 50, 60].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={146} y2={150} stroke={INK} /><T x={X(v)} y={163}>{v}</T></g>)}
        <T x={X(65)} y={182} anchor="end" fill={DIM}>heat given off, kJ/mol</T>
      </svg>
    </Frame>
  );
}

// ---- 10. from heat to an equilibrium constant --------------------------------------------------------------------------------------

export function AmmoniaFigure(): JSX.Element {
  const X = scale(280, 800, 46, 320), E = scale(-100, 0, 218, 24), I = scale(1.2, 3.5, 46, 320), K = scale(-7, 7, 218, 24);
  const h = AMMONIA.map((r): Pt => [X(r.T), E(r.dH)]), s = AMMONIA.map((r): Pt => [X(r.T), E(r.T * r.dS / 1000)]);
  return (
    <Frame id="ammonia" caption="½ N₂ + 3/2 H₂ = NH₃.  Left, the enthalpy and T times the entropy; their distance is the Gibbs energy.  Right, the constant that follows, with the constants measured at 10 atm by Larson and Dodge.">
      <Panels>
        <svg viewBox="0 0 340 260" style={wide(420)} role="img" aria-label="Enthalpy and temperature times entropy of the ammonia synthesis against temperature; the lines cross where K is one">
          <path d={`${line(h.filter(([x]) => x <= X(450) + 0.1))}L${X(T_UNITY)},${E(-49)}${line(s.filter(([x]) => x <= X(450) + 0.1).reverse()).replace("M", "L")}Z`} fill={FLOW} opacity={0.2} />
          <Axes x0={46} x1={320} y0={218} y1={24} X={X} Y={E} xt={[300, 400, 500, 600, 700, 800]} yt={[-100, -80, -60, -40, -20, 0]} xname="temperature, K" yname="kJ/mol" />
          <path d={line(h)} fill="none" stroke={HEAT} strokeWidth={2.4} /><path d={line(s)} fill="none" stroke={COLD} strokeWidth={2.4} />
          <line x1={X(T_UNITY)} x2={X(T_UNITY)} y1={24} y2={218} stroke={DIM} strokeDasharray="4 3" />
          <L x={X(T_UNITY) + 5} y={40}>K = 1 at {f(T_UNITY, 0)} K</L><L x={X(690)} y={E(-52) - 10} fill={HEAT}>ΔH</L><L x={X(690)} y={E(-79) + 24} fill={COLD}>TΔS</L>
          <L x={X(310)} y={E(-58)}>shaded:</L><L x={X(310)} y={E(-58) + 13}>ammonia</L><L x={X(310)} y={E(-58) + 26}>is favored</L>
        </svg>
        <svg viewBox="0 0 340 260" style={wide(420)} role="img" aria-label="Logarithm of the equilibrium constant against the reciprocal temperature with measured points">
          <Axes x0={46} x1={320} y0={218} y1={24} X={I} Y={K} xt={[1.5, 2, 2.5, 3, 3.5]} yt={[-6, -4, -2, 0, 2, 4, 6]} xname="1000 K / T" yname="ln K" />
          <path d={line(AMMONIA.map((r): Pt => [I(1000 / r.T), K(r.lnK)]))} fill="none" stroke={WORK} strokeWidth={2.4} />
          <line x1={46} x2={320} y1={K(0)} y2={K(0)} stroke={INK} strokeWidth={1} />
          {AMMONIA_ROWS.map((r) => <circle key={r.t} cx={I(1000 / r.T)} cy={K(r.lnK)} r={3.6} fill={HEAT} stroke={PAPER} />)}
          <L x={I(2.05)} y={K(-4.6)}>measured, 325 to 500 °C</L><L x={I(2.25)} y={K(3.6)} fill={WORK} anchor="end">from thermal data</L>
        </svg>
      </Panels>
    </Frame>
  );
}

export const FIGURE_IDS = ["motions", "cp-curves", "entropy-area", "ice-ways", "combustion-cycle", "ring-strain", "benzene", "ideal-solubility", "vaporization-entropy", "mixing", "neutralization", "ammonia"] as const;
