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
  KineticTheoryFigures -- the still figures of the chapter `kinetic-theory`
  (BACKLOG C1088).  Every number comes from kineticTheoryFacts.ts: engine curves
  are solid, reference values are hollow marks, and a sketch says that it is one.
  The five moving drawings are in KineticTheorySchemes.tsx.
\*---------------------------------------------------------------------------*/

import {
  CHANNELS, COLL, GASES, MIX_HEAR, NAME, NOBLE, PRESSURE, REC, T0, TEMPS, f, g, kEucken, kModified, knudsen, meanSpeed, muOf, type GasId,
} from "./kineticTheoryFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, PAPER, Panels, REJECT, T, Thin, WORK, wide } from "./figureMarks.js";

const HUE: Readonly<Record<GasId, string>> = { He: HEAT, H2: COLD, N2: FLOW, Ar: WORK, CH4: "var(--mantine-color-red-7)", CO2: REJECT };
const line = (xs: readonly number[], ys: readonly number[], X: (v: number) => number, Y: (v: number) => number): string => xs.map((x, i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(ys[i]!).toFixed(1)}`).join("");
const Hollow = ({ x, y, r = 4.6 }: { x: number; y: number; r?: number }): JSX.Element => <circle cx={x} cy={y} r={r} fill={PAPER} stroke={INK} strokeWidth={1.8} data-reference="" />;

// ---- section 2: six gases at one temperature ----------------------------------------------------------------

export function GasSpeedFigure(): JSX.Element {
  const X = (v: number): number => 110 + (v * 256) / 1800;
  const list = [...GASES].sort((a, b) => REC[a].M - REC[b].M);
  return (
    <Frame id="gas-speeds" caption={`Mean speed of the molecules of six gases at ${T0} K, computed on the page from the molar mass.  The mean kinetic energy is the same in all six.`}>
      <svg viewBox="0 0 440 196" style={wide(560)} role="img" aria-label="Bars of the mean speed of six gases">
        {list.map((id, i) => { const v = meanSpeed(T0, REC[id].M), y = 8 + 31 * i; return (
          <g key={id} data-gas={id}><T x={103} y={y + 16} anchor="end" size={13}>{NAME[id]}, {g(REC[id].M, 3)} g/mol</T>
            <rect x={X(0)} y={y} width={X(v) - X(0)} height={23} fill={HUE[id]} fillOpacity={0.75} stroke={INK} strokeWidth={0.8} /><T x={X(v) + 6} y={y + 16} anchor="start" size={13} bold>{f(v, 0)} m/s</T></g>
        ); })}
      </svg>
    </Frame>
  );
}

// ---- section 3: the swept tube ---------------------------------------------------------------------------------

export function TubeFigure(): JSX.Element {
  const hit = [[338, 70]] as const, miss = [[92, 22], [168, 168], [236, 16], [300, 172]] as const, r = 17;
  return (
    <Frame id="swept-tube" caption="A sketch, not to scale.  The flying molecule sweeps a tube whose radius is one diameter.  It hits the molecule whose center lies inside the tube and passes the ones whose centers lie outside.">
      <svg viewBox="0 -8 440 202" style={wide(560)} role="img" aria-label="A molecule sweeping a tube of gas">
        <rect x={40} y={95 - 2 * r} width={284} height={4 * r} fill={FLOW} fillOpacity={0.15} stroke={FLOW} strokeDasharray="6 4" />
        <line x1={40} x2={318} y1={95} y2={95} stroke={DIM} strokeDasharray="3 4" />
        {miss.map(([x, y]) => <circle key={x} cx={x} cy={y} r={r} fill={PAPER} stroke={INK} strokeWidth={1.4} />)}
        {miss.map(([x, y]) => <circle key={x} cx={x} cy={y} r={2} fill={INK} />)}
        {hit.map(([x, y]) => <g key={x}><circle cx={x} cy={y} r={r} fill={HEAT} fillOpacity={0.6} stroke={INK} strokeWidth={1.4} /><circle cx={x} cy={y} r={2} fill={INK} /><T x={x + 24} y={y - 4} anchor="start" size={13} bold>hit: center</T><T x={x + 24} y={y + 12} anchor="start" size={13} bold>inside</T></g>)}
        <circle cx={40} cy={95} r={r} fill={COLD} fillOpacity={0.65} stroke={INK} strokeWidth={1.4} /><Thin from={[60, 95]} to={[116, 95]} width={2.4} />
        <Thin from={[190, 95]} to={[190, 95 - 2 * r]} both /><T x={197} y={80} anchor="start" size={13}>one diameter</T><T x={120} y={22} anchor="start" size={13} fill={DIM}>missed</T>
      </svg>
    </Frame>
  );
}

// ---- section 4: two layers one free path away -----------------------------------------------------------------------

export function LayersFigure(): JSX.Element {
  const y0 = 105, L = 58;
  return (
    <Frame id="layers" caption="A sketch.  Equal numbers cross the dashed surface both ways.  Those from above bring the speed of the gas one free path higher, and those from below the speed one free path lower.">
      <svg viewBox="0 0 440 214" style={wide(560)} role="img" aria-label="Molecules crossing a surface from one free path above and below">
        <line x1={18} x2={290} y1={y0} y2={y0} stroke={INK} strokeWidth={1.8} strokeDasharray="8 5" /><T x={18} y={y0 - 6} anchor="start" size={13}>surface</T>
        {[-1, 1].map((s) => <line key={s} x1={90} x2={290} y1={y0 + s * L} y2={y0 + s * L} stroke={DIM} strokeDasharray="2 4" />)}
        <Thin from={[76, y0]} to={[76, y0 - L]} both /><T x={69} y={y0 - 26} anchor="end" size={15}>{"\u03bb"}</T><Thin from={[76, y0]} to={[76, y0 + L]} both /><T x={69} y={y0 + 36} anchor="end" size={15}>{"\u03bb"}</T>
        {[130, 180].map((x) => <g key={x}><circle cx={x} cy={y0 - L} r={8} fill={HEAT} stroke={INK} /><Thin from={[x, y0 - L + 10]} to={[x, y0 + 26]} color={HEAT} width={2.6} /></g>)}
        {[220, 270].map((x) => <g key={x}><circle cx={x} cy={y0 + L} r={8} fill={COLD} stroke={INK} /><Thin from={[x, y0 + L - 10]} to={[x, y0 - 26]} color={COLD} width={2.6} /></g>)}
        <line x1={318} x2={318} y1={16} y2={194} stroke={INK} /><line x1={330} x2={424} y1={194} y2={16} stroke={FLOW} strokeWidth={2.6} />
        {[-1, 0, 1].map((s) => { const y = y0 + s * L, x = 330 + (94 * (194 - y)) / 178; return <Thin key={s} from={[318, y]} to={[x, y]} color={s < 0 ? HEAT : s > 0 ? COLD : INK} width={2.2} />; })}
        <T x={372} y={210} size={13}>speed of the gas</T><T x={155} y={34} size={13} fill={HEAT} bold>from the fast side</T><T x={245} y={190} size={13} fill={COLD} bold>from the slow side</T>
      </svg>
    </Frame>
  );
}

// ---- section 5: temperature and pressure ------------------------------------------------------------------------------

export function TemperaturePressureFigure(): JSX.Element {
  const X = (v: number): number => 44 + ((v - 200) * 246) / 800, Y = (v: number): number => 240 - (v * 210) / 60, Q = (P: number): number => 60 + (Math.log10(P) - 3) * 62, Z = (v: number): number => 240 - ((v - 14) * 210) / 6;
  const shift: Partial<Record<GasId, number>> = { CO2: 10, CH4: 6, H2: 4, N2: -3 };
  return (
    <Frame id="temperature-pressure" caption={`Left: viscosity of six gases against temperature, from the engine at low pressure.  The hollow marks are reference values for argon and helium (Kestin and others, 1984); at high temperature the engine lies below them.  Right: the engine's value for nitrogen at ${T0} K and three pressures.  The hollow point at 100 bar is not from the engine: the measured first-order term alone gives 7 % more.`}>
      <Panels>
        <svg viewBox="0 0 340 280" style={wide(460)} role="img" aria-label="Viscosity against temperature">
          <Axes x0={44} x1={290} y0={240} y1={26} X={X} Y={Y} xt={[200, 400, 600, 800, 1000]} yt={[0, 10, 20, 30, 40, 50, 60]} xname="temperature, K" yname="viscosity, µPa s" />
          {GASES.map((id) => <g key={id} data-curve={id}><path d={line(TEMPS, muOf(id).map((v) => v * 1e6), X, Y)} fill="none" stroke={HUE[id]} strokeWidth={2.4} /><T x={294} y={Y(muOf(id)[TEMPS.length - 1]! * 1e6) + 4 + (shift[id] ?? 0)} anchor="start" size={13} bold fill={HUE[id]}>{NAME[id]}</T></g>)}
          {(["Ar", "He"] as const).map((id) => NOBLE[id].map((r) => <Hollow key={id + r.T} x={X(r.T)} y={Y(r.mu.reference * 1e6)} />))}
        </svg>
        <svg viewBox="0 0 340 280" style={wide(460)} role="img" aria-label="Viscosity of nitrogen at three pressures">
          {[14, 15, 16, 17, 18, 19, 20].map((v) => <g key={v}><line x1={44} x2={326} y1={Z(v)} y2={Z(v)} stroke={DIM} strokeOpacity={0.22} /><T x={37} y={Z(v) + 4} anchor="end">{v}</T></g>)}
          <line x1={44} x2={326} y1={240} y2={240} stroke={INK} /><line x1={44} x2={44} y1={240} y2={26} stroke={INK} /><T x={16} y={17} anchor="start" fill={DIM}>viscosity of nitrogen, µPa s</T>
          {[[1e3, "0.01 bar"], [1e5, "1 bar"], [1e7, "100 bar"]].map(([P, n]) => <g key={n}><line x1={Q(P as number)} x2={Q(P as number)} y1={240} y2={245} stroke={INK} /><T x={Q(P as number)} y={258} size={12}>{n}</T></g>)}
          <T x={326} y={275} anchor="end" fill={DIM}>pressure</T>
          <path d={line(PRESSURE.P, PRESSURE.mu.map((v) => v * 1e6), Q, Z)} fill="none" stroke={FLOW} strokeWidth={2.6} />{PRESSURE.P.map((P, i) => <circle key={P} cx={Q(P)} cy={Z(PRESSURE.mu[i]! * 1e6)} r={5} fill={FLOW} stroke={INK} />)}
          <Hollow x={Q(1e7)} y={Z(PRESSURE.mu[2]! * 1.07e6)} r={5.5} /><T x={Q(1e7) - 10} y={Z(PRESSURE.mu[2]! * 1.07e6) + 1} anchor="end" size={12}>first measured term alone</T><T x={Q(1e4)} y={Z(PRESSURE.mu[0]! * 1e6) + 20} size={13} bold>the engine: one value</T>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- section 6: the bands of the Knudsen number ------------------------------------------------------------------------

export function KnudsenFigure(): JSX.Element {
  const X = (v: number): number => 20 + ((Math.log10(v) + 5) * 400) / 7, bands = [{ a: 1e-5, b: 0.01, n: "continuum", o: 0.12 }, { a: 0.01, b: 0.1, n: "slip", o: 0.26 }, { a: 0.1, b: 10, n: "transition", o: 0.42 }, { a: 10, b: 100, n: "free", o: 0.6 }];
  const up = ["10\u207b\u2075", "10\u207b\u2074", "0.001", "0.01", "0.1", "1", "10", "100"];
  return (
    <Frame id="knudsen" caption={`The Knudsen number on a scale of powers of ten, with three channels filled with nitrogen at ${T0} K.  The channels are the example's.  The limits of the bands are approximate, and "free" means that only walls are met.`}>
      <svg viewBox="0 0 440 218" style={wide(640)} role="img" aria-label="Scale of the Knudsen number with four bands and three channels">
        {bands.map((b) => <g key={b.n}><rect x={X(b.a)} y={30} width={X(b.b) - X(b.a)} height={42} fill={FLOW} fillOpacity={b.o} stroke={INK} strokeWidth={0.7} /><T x={(X(b.a) + X(b.b)) / 2} y={56} size={13} bold>{b.n}</T></g>)}
        {up.map((n, i) => <g key={n}><line x1={X(10 ** (i - 5))} x2={X(10 ** (i - 5))} y1={72} y2={78} stroke={INK} /><T x={X(10 ** (i - 5))} y={92} size={12}>{n}</T></g>)}
        <T x={20} y={18} anchor="start" size={13}>free path over width of the channel</T>
        {[...CHANNELS].sort((a, b) => knudsen(a.P, a.L) - knudsen(b.P, b.L)).map((c, i) => { const v = knudsen(c.P, c.L), y = 122 + 32 * i, right = v < 0.01; return (
          <g key={c.id} data-channel={c.id} data-kn={v}><line x1={X(v)} x2={X(v)} y1={66} y2={y - 6} stroke={HEAT} strokeWidth={2} /><circle cx={X(v)} cy={y - 4} r={5} fill={HEAT} stroke={INK} />
            <T x={X(v) + (right ? 10 : -10)} y={y - 3} anchor={right ? "start" : "end"} size={14} bold>{g(v, 2).replace(/^0\.0000(\d)(\d)$/, "$1.$2 × 10\u207b\u2075")}</T><T x={X(v) + (right ? 10 : -10)} y={y + 12} anchor={right ? "start" : "end"} size={13.5}>{c.name}, at {c.at}</T></g>
        ); })}
      </svg>
    </Frame>
  );
}

// ---- section 7: the collision integral -------------------------------------------------------------------------------------

export function OmegaFigure(): JSX.Element {
  const X = (v: number): number => 44 + (Math.log10(v / 0.3) * 290) / Math.log10(100 / 0.3), Y = (v: number): number => 226 - (v * 196) / 3, low: readonly GasId[] = ["CO2", "Ar", "H2", "He"];
  return (
    <Frame id="omega" caption={`The collision integral against temperature divided by the depth of the pull: the fit of the engine's source.  Six gases at ${T0} K are marked.  The dashed line is a hard sphere.`}>
      <svg viewBox="0 0 352 268" style={wide(540)} role="img" aria-label="Collision integral against reduced temperature">
        <Axes x0={44} x1={334} y0={226} y1={30} X={X} Y={Y} xt={[0.3, 1, 3, 10, 30, 100]} yt={[0, 1, 2, 3]} xname="reduced temperature" yname="collision integral" />
        <line x1={44} x2={334} y1={Y(1)} y2={Y(1)} stroke={INK} strokeWidth={1.8} strokeDasharray="7 4" /><T x={334} y={Y(1) - 7} anchor="end" size={13}>hard sphere: 1</T>
        <path d={line(COLL.curve.Tstar, COLL.curve.Omega, X, Y)} fill="none" stroke={FLOW} strokeWidth={2.8} />
        {GASES.map((id) => { const q = COLL.gases[id], d = low.includes(id); return <g key={id} data-gas={id}><circle cx={X(q.Tstar)} cy={Y(q.Omega)} r={5} fill={HUE[id]} stroke={INK} /><line x1={X(q.Tstar)} x2={X(q.Tstar)} y1={Y(q.Omega) + (d ? 6 : -6)} y2={Y(q.Omega) + (d ? 20 : -34)} stroke={DIM} /><T x={X(q.Tstar)} y={Y(q.Omega) + (d ? 34 : -38)} size={13} bold>{NAME[id]}</T></g>; })}
        <T x={X(0.62)} y={Y(2.35)} anchor="start" size={13} fill={DIM}>cold: pulled in, larger</T>
      </svg>
    </Frame>
  );
}

// ---- section 8: conductivity by two recipes ------------------------------------------------------------------------------------

export function ConductivityFigure(): JSX.Element {
  const X = (v: number): number => 62 + (v * 300) / 200, list: readonly GasId[] = ["H2", "He", "CH4", "N2", "Ar", "CO2"];
  return (
    <Frame id="conductivity" caption={`Conductivity of six gases at ${T0} K from the engine, by the two recipes for the internal energy.  For helium and argon, which carry none, the two agree; the hollow marks there are reference values (Kestin and others, 1984).`}>
      <svg viewBox="0 0 440 268" style={wide(600)} role="img" aria-label="Bars of the conductivity of six gases by two recipes">
        {list.map((id, i) => { const y = 8 + 40 * i, a = kEucken(id) * 1e3, b = kModified(id) * 1e3; return (
          <g key={id} data-gas={id}><T x={54} y={y + 20} anchor="end" size={14} bold>{NAME[id]}</T><rect x={X(0)} y={y} width={X(a) - X(0)} height={14} fill={HEAT} fillOpacity={0.8} stroke={INK} strokeWidth={0.7} /><rect x={X(0)} y={y + 15} width={X(b) - X(0)} height={14} fill={COLD} fillOpacity={0.8} stroke={INK} strokeWidth={0.7} />
            {(id === "He" || id === "Ar") && <Hollow x={X(NOBLE[id][0]!.kappa.reference * 1e3)} y={y + 14.5} />}
            <T x={X(Math.max(a, b)) + 9} y={y + 19} anchor="start" size={12.5}>{Math.abs(a - b) < 0.05 ? f(a, 1) : `${f(a, 1)} and ${f(b, 1)}`}</T></g>
        ); })}
        <line x1={X(0)} x2={X(0)} y1={4} y2={244} stroke={INK} /><T x={X(0)} y={262} anchor="start" size={12.5} fill={DIM}>conductivity, mW/(m K)</T>
      </svg>
      <Key items={[{ color: HEAT, name: "Eucken" }, { color: COLD, name: "modified Eucken" }]} />
    </Frame>
  );
}

// ---- section 9: helium and argon together ------------------------------------------------------------------------------------------

export function MixtureFigure(): JSX.Element {
  const X = (v: number): number => 44 + v * 276, Y = (v: number): number => 236 - ((v - 19) * 200) / 6, Z = (v: number): number => 236 - (v * 200) / 160, at300 = NOBLE.mixture.filter((r) => r.T === T0), xs = MIX_HEAR.x.map((x) => (MIX_HEAR.xOf === "He" ? x : 1 - x));
  const muMarks = [[0, NOBLE.Ar[0]!.mu.reference], ...at300.map((r) => [r.xHe, r.mu.reference]), [1, NOBLE.He[0]!.mu.reference]] as [number, number][], kMarks = [[0, NOBLE.Ar[0]!.kappa.reference], ...at300.map((r) => [r.xHe, r.kappa.reference]), [1, NOBLE.He[0]!.kappa.reference]] as [number, number][];
  return (
    <Frame id="mixture" caption={`Helium and argon at ${T0} K.  Lines: the engine, from the two pure gases alone.  Hollow marks: reference values (Kestin and others, 1984).  The viscosity passes through a maximum in both.  The conductivity of the engine lies too high in the middle.`}>
      <Panels>
        <svg viewBox="0 0 340 280" style={wide(460)} role="img" aria-label="Viscosity of helium and argon against composition">
          <Axes x0={44} x1={320} y0={236} y1={26} X={X} Y={Y} xt={[0, 0.25, 0.5, 0.75, 1]} yt={[19, 20, 21, 22, 23, 24, 25]} xname="mole fraction of helium" yname="viscosity, µPa s" />
          <path d={line(xs, MIX_HEAR.mu.map((v) => v * 1e6), X, Y)} fill="none" stroke={FLOW} strokeWidth={2.6} />{muMarks.map(([x, v]) => <Hollow key={x} x={X(x)} y={Y(v * 1e6)} />)}
        </svg>
        <svg viewBox="0 0 340 280" style={wide(460)} role="img" aria-label="Conductivity of helium and argon against composition">
          <Axes x0={44} x1={320} y0={236} y1={26} X={X} Y={Z} xt={[0, 0.25, 0.5, 0.75, 1]} yt={[0, 40, 80, 120, 160]} xname="mole fraction of helium" yname="conductivity, mW/(m K)" />
          <path d={line(xs, MIX_HEAR.kappa.map((v) => v * 1e3), X, Z)} fill="none" stroke={WORK} strokeWidth={2.6} />{kMarks.map(([x, v]) => <Hollow key={x} x={X(x)} y={Z(v * 1e3)} />)}
        </svg>
      </Panels>
    </Frame>
  );
}

