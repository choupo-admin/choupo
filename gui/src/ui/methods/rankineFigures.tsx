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
  rankineFigures -- the figures of the chapter `rankine-cycle` (design
  docs/design/c675-rankine-chapter.md section 4): F1 the plant schematic with
  the engine's state on each line, F2 the energy bar, F3 the T-s diagram, F4
  the h-s diagram, F6 the entropy account.  The tables T1 and T2 are in the
  tool.  Every coordinate is a row of an engine run (the cycle's states, the
  dome and the boiler isobar of steam04_rankine_dome); the page only scales
  them to pixels.  Colours are CSS variables of the theme, never a literal.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  cycleBalance, dome, entropyAccount, isentropicExhaust, isobar, meanHeatTemperature, plateau, specific, states,
  type DomePoint, type StateRow,
} from "./rankineCycleFacts.js";

const INK = "currentColor";
const FAINT = "var(--mantine-color-dimmed)";
const ACCENT = "var(--mantine-color-blue-6)";
const WARM = "var(--mantine-color-red-6)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);

/** The boiler pressure the dome case's isobar is run at, bar (steam04's propsDict). */
export const ISOBAR_P_BAR = 80;
const onIsobar = (st: StateRow, bar: number): boolean => st.P !== null && Math.abs(st.P / 1e5 - bar) < 0.01;

// ---- F1: the plant -------------------------------------------------------------

function badge(st: StateRow): string[] {
  return [
    `state ${st.n}: ${g5(st.T)} K`,
    `${g4(st.P === null ? null : st.P / 1e5)} bar,  x = ${g3(st.vf)}`,
  ];
}

export function PlantSchematic({ run }: { run: RunResult | null }): JSX.Element {
  const st = states(run);
  const b = cycleBalance(run);
  const t = { fontSize: 11, fill: INK } as const;
  const bold = { fontSize: 11, fill: INK, fontWeight: 700 } as const;
  const dev = (x: number, y: number, w: number, h: number, name: string, what: string): JSX.Element => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill="none" stroke={INK} strokeWidth={1.4} />
      <text x={x + w / 2} y={y + 20} textAnchor="middle" {...bold}>{name}</text>
      <text x={x + w / 2} y={y + 36} textAnchor="middle" {...t}>{what}</text>
    </g>
  );
  const arrow = (d: string): JSX.Element => <path d={d} fill="none" stroke={INK} strokeWidth={1.6} markerEnd="url(#rk-arrow)" />;
  const label = (x: number, y: number, s: StateRow, anchor: "start" | "middle" | "end"): JSX.Element => (
    <text x={x} y={y} textAnchor={anchor} {...t} data-state={s.n}>
      {badge(s).map((l, i) => <tspan key={l} x={x} dy={i === 0 ? 0 : 13}>{l}</tspan>)}
    </text>
  );
  return (
    <Box px="sm" py={8} style={CARD} data-card="plant" data-figure-bench="">
      <Box style={SCROLL}>
        <svg viewBox="0 0 760 360" width="100%" style={{ minWidth: 600, maxWidth: 820, display: "block" }} role="img"
          aria-label="A steam power plant: boiler, turbine with generator, condenser and pump in a closed loop, with the engine's state on each line">
          <defs>
            <marker id="rk-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill={INK} />
            </marker>
          </defs>
          <rect x={130} y={40} width={510} height={280} rx={16} fill="none" stroke={FAINT} strokeWidth={1.2} strokeDasharray="7 5" />
          <text x={300} y={34} {...t}>boundary of the cycle (water inside)</text>
          {dev(180, 60, 130, 50, "BOILER", "heat in")}
          {dev(460, 60, 130, 50, "TURBINE", "shaft work out")}
          {dev(460, 250, 130, 50, "CONDENSER", "heat out")}
          {dev(180, 250, 130, 50, "PUMP", "work in")}
          {/* generator on the turbine shaft */}
          <circle cx={680} cy={85} r={24} fill="none" stroke={INK} strokeWidth={1.4} />
          <text x={680} y={89} textAnchor="middle" {...bold}>G</text>
          <line x1={590} y1={85} x2={656} y2={85} stroke={INK} strokeWidth={2.4} />
          <text x={680} y={125} textAnchor="middle" {...t}>generator</text>
          <text x={680} y={139} textAnchor="middle" {...t}>(outside the case)</text>
          {/* the loop */}
          {arrow("M310,85 L458,85")}
          {arrow("M525,112 L525,248")}
          {arrow("M458,275 L312,275")}
          {arrow("M245,248 L245,112")}
          {label(384, 56, st[2]!, "middle")}
          {label(535, 184, st[3]!, "start")}
          {label(384, 291, st[0]!, "middle")}
          {label(236, 184, st[1]!, "end")}
          {/* heat source and cooling water, outside the boundary */}
          <path d="M245,16 L245,58" stroke={WARM} strokeWidth={2} fill="none" markerEnd="url(#rk-arrow)" />
          <text x={254} y={14} {...t}>heat source: {g4(b.Qboiler)} kW</text>
          <path d="M525,302 L525,346" stroke={ACCENT} strokeWidth={2} fill="none" markerEnd="url(#rk-arrow)" />
          <text x={534} y={344} {...t}>cooling water: {g4(b.Qcondenser === null ? null : -b.Qcondenser)} kW</text>
          <text x={535} y={132} {...t}>turbine: {g4(b.Wturbine === null ? null : -b.Wturbine)} kW</text>
          <text x={182} y={314} {...t}>pump: {g3(b.Wpump)} kW</text>
        </svg>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The four devices of a steam power plant and the working fluid between them.  Each line carries the
        numbered state with its temperature, pressure and vapour fraction x from the engine's run; the
        powers are the engine's duties and shaft works, positive magnitudes drawn along the direction of
        the flow of energy.  The heat source and the cooling water lie outside the boundary.
      </Text>
    </Box>
  );
}

// ---- F2: the energy bar --------------------------------------------------------

export function EnergyBar({ run, efficiencyLabel }: { run: RunResult | null; efficiencyLabel: string }): JSX.Element {
  const b = cycleBalance(run);
  const Q = b.Qboiler, Wt = b.Wturbine === null ? null : -b.Wturbine, Wp = b.Wpump, Qc = b.Qcondenser === null ? null : -b.Qcondenser;
  const ok = Q !== null && Q > 0 && Wt !== null && Wp !== null && Qc !== null;
  const W = 640, x0 = 20;
  const seg = (v: number): number => (ok ? (W * v) / (Q! + Wp!) : 0);
  const net = ok ? Wt! - Wp! : 0;
  return (
    <Box px="sm" py={8} style={CARD} data-card="energy-bar" data-figure-bench="">
      <Box style={SCROLL}>
        <svg viewBox="0 0 700 110" width="100%" style={{ minWidth: 560, maxWidth: 760, display: "block" }} role="img"
          aria-label="Heat received and work in, split into net work and heat rejected">
          <text x={x0} y={16} fontSize={11} fill={INK}>energy in: boiler heat + pump work = {g4(ok ? Q! + Wp! : null)} kW</text>
          <rect x={x0} y={22} width={W} height={22} fill="none" stroke={INK} />
          <text x={x0} y={62} fontSize={11} fill={INK}>energy out:</text>
          <rect x={x0} y={68} width={ok ? seg(net) : 0} height={22} fill={ACCENT} fillOpacity={0.35} stroke={INK} />
          <rect x={x0 + (ok ? seg(net) : 0)} y={68} width={ok ? seg(Qc!) : 0} height={22} fill={WARM} fillOpacity={0.25} stroke={INK} />
          <text x={x0 + 4} y={103} fontSize={11} fill={INK}>net work {g4(ok ? net : null)} kW</text>
          <text x={x0 + (ok ? seg(net) : 0) + 4} y={103} fontSize={11} fill={INK}>heat to the cooling water {g4(Qc)} kW</text>
          <text x={x0 + W - 4} y={16} textAnchor="end" fontSize={11} fill={INK} fontWeight={700}>η = {efficiencyLabel}</text>
        </svg>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Everything that enters the cycle as heat or pump work leaves it as net shaft work or as heat to the
        cooling water.  The fraction that becomes net work is the thermal efficiency η.
      </Text>
    </Box>
  );
}

// ---- F3 and F4: the diagrams --------------------------------------------------

interface Axis { lo: number; hi: number; px0: number; px1: number }
const at = (a: Axis, v: number): number => a.px0 + ((v - a.lo) / (a.hi - a.lo)) * (a.px1 - a.px0);
const poly = (pts: readonly (readonly [number, number])[]): string => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** `isobarBar`: the pressure the properties run drew the boiler isobar at (the case's own when omitted). */
interface DiagramProps { run: RunResult | null; domeRun: RunResult | null; isobarBar?: number }

/** The dome polyline: saturated liquid up the left, saturated vapour down the right. */
function domeLine(d: readonly DomePoint[], fx: (p: DomePoint, side: "f" | "g") => [number, number]): [number, number][] {
  return [...d.map((p) => fx(p, "f")), ...[...d].reverse().map((p) => fx(p, "g"))];
}

function Diagram({ run, domeRun, kind, isobarBar = ISOBAR_P_BAR }: DiagramProps & { kind: "Ts" | "hs" }): JSX.Element {
  const st = states(run), iso = isentropicExhaust(run);
  const d = dome(domeRun), pl = plateau(domeRun), ib = isobar(domeRun);
  const ts = kind === "Ts";
  const W = 700, H = 380, L = 62, R = 20, T = 18, B = 46;
  const ySet = (p: { T: number; h_f: number; h_g: number }, side: "f" | "g"): number => (ts ? p.T : side === "f" ? p.h_f : p.h_g);
  const ys = [
    ...d.flatMap((p) => [ySet(p, "f"), ySet(p, "g")]),
    ...st.map((s) => (ts ? s.T : s.h)),
    ...(iso.h !== null && !ts ? [iso.h] : []), ...(iso.T !== null && ts ? [iso.T] : []),
  ].filter((v): v is number => v !== null && Number.isFinite(v));
  const xs = [...d.flatMap((p) => [p.s_f, p.s_g]), ...st.map((s) => s.s).filter((v): v is number => v !== null)];
  const ok = ys.length > 0 && xs.length > 0 && st.every((s) => s.s !== null && s.T !== null && s.h !== null);
  if (!ok) return <Box px="sm" py={8} style={CARD}><Text size="sm" c="dimmed">The diagram is drawn when the run and the dome are in.</Text></Box>;
  const yTop = Math.max(...ys), yBot = ts ? Math.min(...ys, 273) : Math.min(...ys, 0);
  const xr: Axis = { lo: 0, hi: Math.max(...xs) * 1.03, px0: L, px1: W - R };
  const yr: Axis = { lo: yBot, hi: yTop * 1.04, px0: H - B, px1: T };
  const X = (s: number): number => at(xr, s);
  const Y = (s: StateRow | number): number => at(yr, typeof s === "number" ? s : ts ? s.T! : s.h!);
  const [s1, s2, s3, s4] = st as [StateRow, StateRow, StateRow, StateRow];
  const bell = domeLine(d, (p, side) => [X(side === "f" ? p.s_f : p.s_g), Y(ySet(p, side))]);
  // the boiler path: the isobar's liquid rows, the plateau, the isobar's vapour rows, cut at states 2 and 3
  let boiler: [number, number][] | null = null;
  if (onIsobar(s3, isobarBar) && pl && ib.length > 0 && s2.T !== null && s3.T !== null) {
    const liquid = ib.filter((p) => p.T > s2.T! && p.T < pl.T);
    const vapour = ib.filter((p) => p.T > pl.T && p.T < s3.T!);
    const pt = (p: { T: number; h: number; s: number }): [number, number] => [X(p.s), Y(ts ? p.T : p.h)];
    boiler = [
      [X(s2.s!), Y(s2)], ...liquid.map(pt),
      [X(pl.s_f), Y(ts ? pl.T : pl.h_f)], [X(pl.s_g), Y(ts ? pl.T : pl.h_g)],
      ...vapour.map(pt), [X(s3.s!), Y(s3)],
    ];
  }
  const Tm = meanHeatTemperature(run);
  const dots = st.map((s) => (
    <g key={s.n}>
      <circle cx={X(s.s!)} cy={Y(s)} r={4} fill={INK} />
      <text x={X(s.s!) + (s.n === 2 ? -8 : 7)} y={Y(s) + (s.n === 1 ? 15 : -6)} textAnchor={s.n === 2 ? "end" : "start"} fontSize={12} fill={INK} fontWeight={700}>{s.n}</text>
    </g>
  ));
  const ticksY = ts ? [300, 400, 500, 600, 700, 800] : [0, 1000, 2000, 3000];
  const ticksX = [0, 2, 4, 6, 8];
  return (
    <Box px="sm" py={8} style={CARD} data-card={ts ? "ts-diagram" : "hs-diagram"} data-figure-bench="">
      <Box style={SCROLL}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ minWidth: 560, maxWidth: 780, display: "block" }} role="img"
          aria-label={ts ? "Temperature-entropy diagram of the steam cycle on the saturation dome" : "Enthalpy-entropy diagram of the steam cycle on the saturation dome"}>
          <polyline points={poly(bell)} fill="none" stroke={FAINT} strokeWidth={1.6} />
          {ticksX.filter((v) => v <= xr.hi).map((v) => (
            <g key={`x${v}`}><line x1={X(v)} y1={H - B} x2={X(v)} y2={H - B + 4} stroke={INK} />
              <text x={X(v)} y={H - B + 17} textAnchor="middle" fontSize={11} fill={INK}>{v}</text></g>
          ))}
          {ticksY.filter((v) => v >= yr.lo && v <= yr.hi).map((v) => (
            <g key={`y${v}`}><line x1={L - 4} y1={Y(v)} x2={L} y2={Y(v)} stroke={INK} />
              <text x={L - 7} y={Y(v) + 4} textAnchor="end" fontSize={11} fill={INK}>{v}</text></g>
          ))}
          <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={INK} />
          <line x1={L} y1={T} x2={L} y2={H - B} stroke={INK} />
          <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" fontSize={11} fill={INK}>specific entropy, s (kJ/(kg K))</text>
          <text x={14} y={(T + H - B) / 2} fontSize={11} fill={INK} transform={`rotate(-90 14 ${(T + H - B) / 2})`} textAnchor="middle">
            {ts ? "temperature, T (K)" : "specific enthalpy, h (kJ/kg)"}
          </text>
          {/* mean temperature of heat addition (T-s only) */}
          {ts && Tm !== null && (
            <g data-line="Tm">
              <line x1={X(s2.s!)} y1={Y(Tm)} x2={X(s3.s!)} y2={Y(Tm)} stroke={ACCENT} strokeWidth={1.2} strokeDasharray="5 4" />
              <text x={X(s2.s!) + 4} y={Y(Tm) - 5} fontSize={11} fill={ACCENT}>T_m = {g4(Tm)} K</text>
            </g>
          )}
          {/* boiler path */}
          {boiler
            ? <polyline points={poly(boiler)} fill="none" stroke={INK} strokeWidth={2} data-leg="2-3" />
            : <line x1={X(s2.s!)} y1={Y(s2)} x2={X(s3.s!)} y2={Y(s3)} stroke={INK} strokeWidth={2} data-leg="2-3" />}
          {/* the expansion: real, and the isentropic one */}
          <line x1={X(s3.s!)} y1={Y(s3)} x2={X(s4.s!)} y2={Y(s4)} stroke={INK} strokeWidth={2} data-leg="3-4" />
          {iso.s !== null && (ts ? iso.T !== null : iso.h !== null) && (
            <g data-leg="3-4s">
              <line x1={X(s3.s!)} y1={Y(s3)} x2={X(iso.s)} y2={Y(ts ? iso.T! : iso.h!)} stroke={INK} strokeWidth={1.2} strokeDasharray="4 3" />
              <circle cx={X(iso.s)} cy={Y(ts ? iso.T! : iso.h!)} r={3} fill="none" stroke={INK} />
              <text x={X(iso.s) + 6} y={Y(ts ? iso.T! : iso.h!) + 14} fontSize={11} fill={INK}>4s</text>
            </g>
          )}
          {/* the condenser and the pump */}
          <line x1={X(s4.s!)} y1={Y(s4)} x2={X(s1.s!)} y2={Y(s1)} stroke={INK} strokeWidth={2} data-leg="4-1" />
          <line x1={X(s1.s!)} y1={Y(s1)} x2={X(s2.s!)} y2={Y(s2)} stroke={INK} strokeWidth={2} data-leg="1-2" />
          {dots}
        </svg>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        {ts
          ? "The cycle on the saturation dome of water.  The grey bell is the saturation curve; the heavy line is the cycle, 1 to 2 the pump, 2 to 3 the boiler at constant pressure through the dome, 3 to 4 the real expansion, 4 to 1 the condenser; the dashed line from 3 is the isentropic expansion, ending at 4s.  The dashed horizontal line is the mean temperature of heat addition.  The pump leg is too short to see at this scale."
          : "The same cycle on the enthalpy-entropy diagram.  Vertical distances are energies per kg: the rise from 2 to 3 is the boiler heat, the drop from 3 to 4 the turbine work and the drop from 3 to 4s the work of the isentropic expansion."}
        {" "}Dome and boiler isobar from the properties case, states from the cycle's run.
      </Text>
    </Box>
  );
}

export function TsDiagram(p: DiagramProps): JSX.Element { return <Diagram {...p} kind="Ts" />; }
export function HsDiagram(p: DiagramProps): JSX.Element { return <Diagram {...p} kind="hs" />; }

// ---- F6: the entropy account ---------------------------------------------------

/** The units of the case, as the chapter names the devices. */
const DEVICE_WORD: Readonly<Record<string, string>> = { feedPump: "pump", steamTurbine: "turbine" };

export function EntropyAccountFigure({ run }: { run: RunResult | null }): JSX.Element {
  const a = entropyAccount(run);
  const rows = a.generated;
  const max = Math.max(1e-9, ...rows.map((r) => r.S_gen ?? 0), a.inWithHeat ?? 0, a.outWithHeat === null ? 0 : -a.outWithHeat);
  const bar = (v: number | null): number => (v === null ? 0 : (360 * Math.abs(v)) / max);
  const lines: { name: string; v: number | null; fill: string }[] = [
    { name: "in with the boiler heat, Q / T", v: a.inWithHeat, fill: WARM },
    ...rows.map((r) => ({ name: `generated in the ${DEVICE_WORD[r.unit] ?? r.unit}`, v: r.S_gen, fill: INK })),
    { name: "out with the condenser heat, −Q / T", v: a.outWithHeat === null ? null : -a.outWithHeat, fill: ACCENT },
  ];
  return (
    <Box px="sm" py={8} style={CARD} data-card="entropy-account" data-figure-bench="">
      <Box style={SCROLL}>
        <svg viewBox="0 0 700 190" width="100%" style={{ minWidth: 560, maxWidth: 760, display: "block" }} role="img"
          aria-label="Entropy received with the heat, generated in each device and rejected with the heat">
          {lines.map((l, i) => (
            <g key={l.name} data-entropy-row={l.name}>
              <text x={240} y={22 + i * 26} textAnchor="end" fontSize={11} fill={INK}>{l.name}</text>
              <rect x={248} y={8 + i * 26} width={bar(l.v)} height={16} fill={l.fill} fillOpacity={0.4} stroke={INK} />
              <text x={254 + bar(l.v)} y={21 + i * 26} fontSize={11} fill={INK}>{l.v !== null && Math.abs(l.v) < 1e-5 * max ? "0" : g4(l.v)} W/K</text>
            </g>
          ))}
        </svg>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The entropy account of the cycle in W/K, each bar from the engine's second-law ledger.  The entropy
        that enters with the boiler heat plus what the devices generate leaves with the condenser heat; the
        fluid returns to state 1, so nothing accumulates.
      </Text>
    </Box>
  );
}

/** Used by the tool: the state rows with their entropy, for the state table. */
export { specific };
