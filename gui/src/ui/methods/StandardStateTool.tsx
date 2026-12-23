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
  StandardStateTool -- the chapter "Enthalpy, standard state and equilibrium"
  as a handbook chapter with a live engine (registry id `standard-state`;
  C535, DEV.md 4c, C32).

  ZERO PHYSICS IN THE PANEL.  Every enthalpy drawn is read from a live
  `choupoProps` run of the witness (42 `propertyPoint` ops on SRK, one per
  node of the grid), through each op's own diagnostics: H_ig, H_R and
  H_real in J/mol on the engine's elements datum.  The REFERENCE points are
  read from the witness's shipped CSV (Leachman 2009 through CoolProp,
  re-computed by bin/curate/reference_h2_enthalpy.py).  What the page
  computes: a subtraction (both sets shifted to h(300 K, 1 bar) = 0), the
  zero shift set by the control (one constant added to every value), and
  differences between two states.  The worked examples read these values;
  the text is in standardStateLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Select, Slider, Stack, Switch,
  Table, Text, Title,
} from "@mantine/core";

import { methodCase, useMethodRun } from "../../case/methodRun.js";
import { KnobField, PanelNote } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  STANDARD_STATE_LIMITS, STANDARD_STATE_OPENING, STANDARD_STATE_QUIZ, STANDARD_STATE_STEPS,
} from "./standardStateLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";

/** The witness, its grid, and the op names the GUI reads (`h_T<K>_P<bar>`). */
export const STANDARD_STATE_WITNESS = "props/thermo/standardState01_hydrogen_enthalpy_TP";
export const GRID_T: readonly number[] = [300, 400, 500, 600, 700, 800, 900, 1000];
export const GRID_P: readonly number[] = [1, 100, 300, 600, 1000];
/** The green-ammonia converter's state, evaluated by two extra ops. */
export const CONVERTER = { T: 733.15, P: 150, key: "h_converter", key1bar: "h_converter_1bar" };
/** The shipped reference (see the witness's constant/experimental/). */
export const REFERENCE_PATH =
  "constant/experimental/hydrogen_Hmolar_leachman2009_coolprop.csv";

export function nodeKey(T: number, P: number): string {
  return `h_T${T}_P${P}`;
}

/** One engine node, J/mol on the elements datum. */
export interface HPoint { hig: number; hr: number; hreal: number; }

export function refKey(T: number, P: number): string {
  return `${Number(T)}|${Number(P)}`;
}

/** The reference CSV: `#` comments, one header, `T_K,P_bar,Hmolar,Hmolar_residual`. */
export function parseReference(csv: string): Map<string, { h: number; hr: number }> {
  const out = new Map<string, { h: number; hr: number }>();
  let header: string[] | null = null;
  for (const raw of csv.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const cells = line.split(",");
    if (!header) { header = cells; continue; }
    const col = (name: string): number => {
      const i = header!.indexOf(name);
      if (i < 0) throw new Error(`reference CSV has no column ${name}`);
      return Number(cells[i]);
    };
    out.set(refKey(col("T_K"), col("P_bar")),
      { h: col("Hmolar_J_mol"), hr: col("Hmolar_residual_J_mol") });
  }
  return out;
}

function fmt(v: number | null | undefined, d: number): string {
  return v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d).replace(/^-(?=0(\.0*)?$)/, "").replace("-", "\u2212") : "\u2026";
}

const SERIES_COLOURS = [
  "var(--mantine-color-blue-9)", "var(--mantine-color-blue-6)",
  "var(--mantine-color-cyan-6)", "var(--mantine-color-teal-6)",
  "var(--mantine-color-green-6)", "var(--mantine-color-lime-7)",
  "var(--mantine-color-yellow-7)", "var(--mantine-color-orange-6)",
];

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = (
  <Text size="sm" c="dimmed">The example is evaluated once the engine's run has arrived.</Text>
);

export function StandardStateTool(): JSX.Element {
  const run = useMethodRun(STANDARD_STATE_WITNESS, [], "grid", "choupoProps");
  const live: EngineRun = { mode: "live", case: STANDARD_STATE_WITNESS, busy: run.busy, runKey: "grid" };
  const [axis, setAxis] = useState<"T" | "P">("T");
  const [zero, setZero] = useState(0);              // kJ/mol added to every value
  const [showRef, setShowRef] = useState(true);
  const [withResidual, setWithResidual] = useState(true);
  const [fixed, setFixed] = useState<string>("1");   // the held variable's value
  const [a, setA] = useState<string>("300");
  const [b, setB] = useState<string>("1000");

  //  The engine's nodes, by (T, P).
  const engine = useMemo(() => {
    const byName = new Map<string, { [k: string]: number }>();
    for (const o of run.result?.operationResults ?? [])
      if (o.type === "propertyPoint") byName.set(o.name, o.diagnostics);
    const pt = (name: string): HPoint | null => {
      const d = byName.get(name);
      if (!d) return null;
      const hig = d["H_ig"], hr = d["H_R"], hreal = d["H_real"];
      return [hig, hr, hreal].every((v) => typeof v === "number" && Number.isFinite(v))
        ? { hig: hig!, hr: hr!, hreal: hreal! } : null;
    };
    const grid = new Map<string, HPoint>();
    let complete = byName.size > 0;
    for (const T of GRID_T) for (const P of GRID_P) {
      const p = pt(nodeKey(T, P));
      if (p) grid.set(refKey(T, P), p); else complete = false;
    }
    return { grid, complete, conv: pt(CONVERTER.key), conv1: pt(CONVERTER.key1bar) };
  }, [run.result]);

  //  The reference, from the witness's shipped CSV.
  const reference = useMemo(() => {
    try {
      const csv = methodCase(STANDARD_STATE_WITNESS, []).extraFiles?.[REFERENCE_PATH];
      return csv ? parseReference(csv) : null;
    } catch { return null; }
  }, []);

  const h0 = engine.grid.get(refKey(300, 1))?.hreal ?? null;
  const r0 = reference?.get(refKey(300, 1))?.h ?? null;
  /** Drawn value, kJ/mol: engine, shifted to the common zero plus the control. */
  const hEng = (T: number, P: number): number | null => {
    const p = engine.grid.get(refKey(T, P));
    return p && h0 !== null ? (p.hreal - h0) / 1000 + zero : null;
  };
  const hRef = (T: number, P: number): number | null => {
    const r = reference?.get(refKey(T, P));
    return r && r0 !== null ? (r.h - r0) / 1000 + zero : null;
  };
  /** Difference between two grid states, kJ/mol (the zero cancels). */
  const dE = (T1: number, P1: number, T2: number, P2: number): number | null => {
    const x = engine.grid.get(refKey(T1, P1)), y = engine.grid.get(refKey(T2, P2));
    return engine.complete && x && y ? (y.hreal - x.hreal) / 1000 : null;
  };
  const dR = (T1: number, P1: number, T2: number, P2: number): number | null => {
    const x = reference?.get(refKey(T1, P1)), y = reference?.get(refKey(T2, P2));
    return x && y ? (y.h - x.h) / 1000 : null;
  };

  //  The two-point comparison of the figure.
  const held = Number(fixed), va = Number(a), vb = Number(b);
  const at = (f: (T: number, P: number) => number | null, v: number) =>
    axis === "T" ? f(v, held) : f(held, v);
  const dEng = engine.complete ? (at(hEng, vb) ?? NaN) - (at(hEng, va) ?? NaN) : null;
  const dRef = reference ? (at(hRef, vb) ?? NaN) - (at(hRef, va) ?? NaN) : null;

  //  The residuals' disagreement, where it is largest.
  const worst = useMemo(() => {
    if (!engine.complete || !reference) return null;
    let w: { T: number; P: number; eng: number; ref: number } | null = null;
    for (const T of GRID_T) for (const P of GRID_P) {
      const e = engine.grid.get(refKey(T, P))!.hr, r = reference.get(refKey(T, P))?.hr;
      if (r === undefined) continue;
      if (!w || Math.abs(e - r) > Math.abs(w.eng - w.ref)) w = { T, P, eng: e, ref: r };
    }
    return w;
  }, [engine, reference]);

  const chart = (() => {
    if (!engine.complete || h0 === null) return null;
    const W = 600, H = 300, L = 60, R = 70, Tp = 14, B = 40;
    const xs = axis === "T" ? GRID_T : GRID_P;
    const series = axis === "T" ? GRID_P : GRID_T;
    const xLo = xs[0]!, xHi = xs[xs.length - 1]!;
    const all: number[] = [];
    for (const T of GRID_T) for (const P of GRID_P) {
      const e = hEng(T, P); if (e !== null) all.push(e);
      const r = showRef ? hRef(T, P) : null; if (r !== null) all.push(r);
    }
    const vLo = Math.min(...all) - 0.5, vHi = Math.max(...all) + 0.5;
    const px = (x: number) => L + ((x - xLo) / (xHi - xLo)) * (W - L - R);
    const py = (v: number) => Tp + ((vHi - v) / (vHi - vLo)) * (H - Tp - B);
    const valueOf = (s: number, x: number, f: typeof hEng) =>
      axis === "T" ? f(x, s) : f(s, x);
    const yTicks = (() => {
      const span = vHi - vLo, stp = span > 12 ? 5 : span > 4 ? 1 : 0.5;
      const t: number[] = [];
      for (let v = Math.ceil(vLo / stp) * stp; v <= vHi; v += stp) t.push(Number(v.toFixed(3)));
      return t;
    })();
    const hiA = at(hEng, va), hiB = at(hEng, vb);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
        aria-label="molar enthalpy of hydrogen against temperature and pressure">
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={GRID} />
        <line x1={L} y1={Tp} x2={L} y2={H - B} stroke={GRID} />
        <text x={(W - R + L) / 2} y={H - 8} fontSize={11} fill={INK} textAnchor="middle">
          {axis === "T" ? "temperature [K]  (one curve per pressure)"
            : "pressure [bar]  (one curve per temperature)"}
        </text>
        <text x={6} y={Tp - 2} fontSize={11} fill={INK}>h − h(300 K, 1 bar) [kJ/mol]</text>
        {xs.map((x) => (
          <text key={x} x={px(x)} y={H - B + 14} fontSize={10} fill={INK}
            textAnchor="middle">{x}</text>
        ))}
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={L - 3} y1={py(v)} x2={W - R} y2={py(v)} stroke={GRID} strokeDasharray="2 4" />
            <text x={L - 10} y={py(v) + 3} fontSize={10} fill={INK} textAnchor="end">{v}</text>
          </g>
        ))}
        {series.map((s, i) => {
          const pts = xs.map((x) => [px(x), py(valueOf(s, x, hEng) ?? 0)] as const);
          const colour = SERIES_COLOURS[i % SERIES_COLOURS.length];
          //  The legend is a stacked column in the right margin, never a label
          //  at each line's end: the isobars lie within a kilojoule of one
          //  another at 1000 K, and five end-labels there overprint.
          const legendY = Tp + 10 + 11 * i;
          return (
            <g key={s}>
              <polyline fill="none" stroke={colour} strokeWidth={1.5}
                points={pts.map((p) => p.join(",")).join(" ")} />
              {pts.map((p, k) => <circle key={k} cx={p[0]} cy={p[1]} r={2.5} fill={colour} />)}
              {showRef && xs.map((x, k) => {
                const r = valueOf(s, x, hRef);
                return r === null ? null : (
                  <circle key={`r${k}`} cx={px(x)} cy={py(r)} r={4}
                    fill="none" stroke={colour} strokeWidth={1} />
                );
              })}
              <line x1={W - R + 6} y1={legendY - 3} x2={W - R + 18} y2={legendY - 3}
                stroke={colour} strokeWidth={2} />
              <text x={W - R + 22} y={legendY} fontSize={9} fill={colour}>
                {axis === "T" ? `${s} bar` : `${s} K`}
              </text>
            </g>
          );
        })}
        {hiA !== null && (
          <circle cx={px(va)} cy={py(hiA)} r={6} fill="none"
            stroke="var(--mantine-color-red-6)" strokeWidth={2} />
        )}
        {hiB !== null && (
          <circle cx={px(vb)} cy={py(hiB)} r={6} fill="none"
            stroke="var(--mantine-color-red-6)" strokeWidth={2} />
        )}
      </svg>
    );
  })();

  const heldOptions = (axis === "T" ? GRID_P : GRID_T).map((v) => String(v));
  const varyOptions = (axis === "T" ? GRID_T : GRID_P).map((v) => String(v));
  const switchAxis = (v: string) => {
    const ax = v as "T" | "P";
    setAxis(ax);
    if (ax === "T") { setFixed("1"); setA("300"); setB("1000"); }
    else { setFixed("300"); setA("1"); setB("1000"); }
  };

  const conv = engine.conv, conv1 = engine.conv1;
  const convRef = reference?.get(refKey(CONVERTER.T, CONVERTER.P))?.hr ?? null;
  const convShown = conv ? (withResidual ? conv.hreal : conv.hig) / 1000 : null;

  const alerts = run.err ? (
    <Alert color="red" variant="light" title="The engine stopped the run">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
    </Alert>
  ) : null;

  // ---- the figure and its controls: first on the page ---------------------------
  const figureBench = (
    <Stack gap="xs" data-card="standard-state-figure">
      <Text size="xs" c={INK}>
        Molar enthalpy of hydrogen against temperature and pressure.  Filled points and lines: the engine (SRK)
        at the 40 nodes of the grid, straight segments between them.  Hollow rings: the reference equation of
        state (Leachman 2009, through CoolProp).  Both sets are measured from the state 300 K and 1 bar.  Red
        rings: the two states A and B of the difference.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(220px, 270px) 1fr" }}>
        <Stack gap={8}>
          <OriginMark of="assumption" set={["the states, the axis and the zero of the enthalpy"]} />
          <SegmentedControl size="xs" fullWidth value={axis} onChange={switchAxis}
            data={[{ value: "T", label: "vary T, hold P" }, { value: "P", label: "vary P, hold T" }]} />
          <Select size="xs" label={axis === "T" ? "pressure held [bar]" : "temperature held [K]"}
            data={heldOptions} value={fixed} onChange={(v) => v && setFixed(v)} allowDeselect={false} />
          <Group grow gap="xs">
            <Select size="xs" label={`state A [${axis === "T" ? "K" : "bar"}]`}
              data={varyOptions} value={a} onChange={(v) => v && setA(v)} allowDeselect={false} />
            <Select size="xs" label={`state B [${axis === "T" ? "K" : "bar"}]`}
              data={varyOptions} value={b} onChange={(v) => v && setB(v)} allowDeselect={false} />
          </Group>
          <KnobField label={`zero of the enthalpy: constant added to every value = ${fmt(zero, 1)} kJ/mol`}>
            <Slider min={-10} max={10} step={0.5} value={zero} onChange={setZero} label={null} />
          </KnobField>
          <Switch size="xs" checked={showRef} onChange={(e) => setShowRef(e.currentTarget.checked)}
            label="reference equation of state shown (hollow rings)" />
          <PanelNote>
            The case <code>tutorials/{STANDARD_STATE_WITNESS}</code> runs in the browser, on the WASM build of{" "}
            <code>choupoProps</code>: 42 <code>propertyPoint</code> operations on SRK.  The page computes only
            the subtraction, the zero shift and the differences.
          </PanelNote>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of={["engine", "page", "reference"]} run={live}
            note="filled points: SRK in the engine; hollow rings: the reference equation of state the witness ships; the zero shift and the differences: this page" />
          {run.busy && (
            <Group gap="sm" mb={6}><Loader size="xs" />
              <Text size="xs" c="dimmed">one property run</Text>
            </Group>
          )}
          {chart ?? (
            <Text size="sm" c={INK}>
              {run.busy ? "computing the 42 states…" : "the engine's values have yet to arrive"}
            </Text>
          )}
          <Group gap="xs" wrap="wrap" mt={6}>
            <Badge variant="light" color="blue" tt="none">
              Δh(A→B) engine: {fmt(dEng, 3)} kJ/mol
            </Badge>
            <Badge variant="light" color="gray" tt="none">
              Δh(A→B) reference: {fmt(dRef, 3)} kJ/mol
            </Badge>
            <Badge variant="light" color="orange" tt="none">
              zero shifted by {fmt(zero, 1)} kJ/mol: differences unchanged
            </Badge>
          </Group>
          {worst && (
            <Text size="xs" c="dimmed" mt={6}>
              Largest disagreement of the two residuals: {worst.T} K, {worst.P} bar, engine{" "}
              {fmt(worst.eng / 1000, 3)} against reference {fmt(worst.ref / 1000, 3)} kJ/mol.  The ideal-gas
              parts agree to a few joules per mole everywhere; the residual is where SRK differs from the
              measurements the reference equation is fitted to.
            </Text>
          )}
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: differences between states -----------------------------------
  const diffRow = (label: string, T1: number, P1: number, T2: number, P2: number): JSX.Element => {
    const e = dE(T1, P1, T2, P2), r = dR(T1, P1, T2, P2);
    return (
      <Table.Tr key={label}>
        <Table.Td>{label}</Table.Td>
        <Table.Td>{fmt(e, 2)}</Table.Td><Table.Td>{fmt(r, 2)}</Table.Td>
        <Table.Td>{fmt(e !== null && r !== null ? e - r : null, 2)}</Table.Td>
      </Table.Tr>
    );
  };
  const example1 = (
    <Example n={1} title="Enthalpy differences of hydrogen between two states">
      <OriginMark of={["engine", "reference"]} run={live}
        note="the engine's H_real at two nodes of the grid and the shipped reference table at the same two states" />
      <OriginMark of="page" arithmetic="Δh = [H_real(T2, P2) − H_real(T1, P1)] / 1000, in kJ/mol; the difference column is engine minus reference" />
      {engine.complete && reference ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-differences="">
            <Table.Thead><Table.Tr>
              <Table.Th>change of state</Table.Th><Table.Th>engine, kJ/mol</Table.Th>
              <Table.Th>reference, kJ/mol</Table.Th><Table.Th>engine − reference, kJ/mol</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {diffRow("300 K to 1000 K at 1 bar", 300, 1, 1000, 1)}
              {diffRow("1 bar to 1000 bar at 300 K", 300, 1, 300, 1000)}
              {diffRow("1 bar to 1000 bar at 1000 K", 1000, 1, 1000, 1000)}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        Over this range the enthalpy of hydrogen changes far more with temperature than with pressure.  The
        pressure contribution is not zero and occurs without any change of temperature.
      </Text>
    </Example>
  );

  // ---- Example 2: the pressure correction --------------------------------------
  const corrP = [100, 300, 600, 1000];
  const corrT = [300, 600, 1000];
  const example2 = (
    <Example n={2} title="Pressure correction of the enthalpy along three isotherms">
      <OriginMark of={["engine", "reference"]} run={live}
        note="H_real of the engine and the shipped reference table, at the nodes of the grid" />
      <OriginMark of="page" arithmetic="bracket = [H_real(T, P) − H_real(T, 1 bar)] / 1000 in kJ/mol, the second term of h(T, P) = h(T, 1 bar) + bracket" />
      {engine.complete && reference ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-correction="">
            <Table.Thead><Table.Tr>
              <Table.Th>T, K</Table.Th>
              {corrP.map((P) => <Table.Th key={P}>P = {P} bar: engine / reference, kJ/mol</Table.Th>)}
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {corrT.map((T) => (
                <Table.Tr key={T}>
                  <Table.Td>{T}</Table.Td>
                  {corrP.map((P) => (
                    <Table.Td key={P}>{fmt(dE(T, 1, T, P), 3)} / {fmt(dR(T, 1, T, P), 3)}</Table.Td>
                  ))}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The bracket is positive along every isotherm shown and grows with pressure, as the sign of
        v(1 − Tα_P) requires for hydrogen at these temperatures.  Against the enthalpy rise with temperature
        it is the smaller term at every pressure of the table.
      </Text>
    </Example>
  );

  // ---- Example 3: the real gas at 1 bar is not the standard state ---------------
  const example3 = (
    <Example n={3} title="Real gas and ideal gas at 1 bar">
      <OriginMark of="engine" run={live}
        note="H_R of the engine at 1 bar, from the operation's own diagnostics" />
      {engine.complete && conv1 ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-onebar="">
            <Table.Thead><Table.Tr>
              <Table.Th>state</Table.Th><Table.Th>H_R (real minus ideal gas), J/mol</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>300 K, 1 bar</Table.Td>
                <Table.Td>{fmt(engine.grid.get(refKey(300, 1))!.hr, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>{CONVERTER.T} K, 1 bar</Table.Td>
                <Table.Td>{fmt(conv1.hr, 2)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The real gas at the standard pressure differs from the standard state by a small amount, which is not
        zero: the first is a state the gas can be in, the second is the rule the tables are built on.
      </Text>
    </Example>
  );

  // ---- Example 4: the converter's hydrogen --------------------------------------
  const example4 = (
    <Example n={4} title={`Enthalpy of hydrogen at ${CONVERTER.T} K and ${CONVERTER.P} bar`}>
      <OriginMark of={["engine", "reference"]} run={live}
        note="the engine's SRK at the green-ammonia converter's state, beside the shipped reference residual" />
      <OriginMark of="page" arithmetic="residual share = H_R / H_ig, both from the engine, in %; H_ig is the ideal-gas rise from 298.15 K because hydrogen is an element and its ideal-gas enthalpy is zero at 298.15 K on the elements datum" />
      <Switch size="xs" checked={withResidual}
        onChange={(e) => setWithResidual(e.currentTarget.checked)}
        label="SRK residual included" />
      {conv ? (
        <>
          <Group gap="xs" wrap="wrap">
            <Badge variant="light" color="blue" tt="none">
              ideal-gas rise from 298.15 K, H_ig: {fmt(conv.hig / 1000, 3)} kJ/mol
            </Badge>
            <Badge variant="light" color={withResidual ? "teal" : "red"} tt="none">
              h at the converter: {fmt(convShown, 3)} kJ/mol{withResidual ? "" : " (residual dropped)"}
            </Badge>
            <Badge variant="light" color="gray" tt="none">
              residual H_R: engine {fmt(conv.hr / 1000, 3)}, reference{" "}
              {fmt(convRef !== null ? convRef / 1000 : null, 3)} kJ/mol
            </Badge>
          </Group>
          <Text size="sm">
            The ideal-gas pricing of the state omits {fmt(conv.hr / 1000, 3)} kJ/mol, which is{" "}
            {fmt(100 * conv.hr / conv.hig, 1)} % of the ideal-gas enthalpy rise from 298.15 K to {CONVERTER.T} K.
            The three terms of the enthalpy datum below reduce, for hydrogen, to H_ig + H_R, since the
            formation enthalpy of an element in its reference state is zero.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  // ---- Example 5: the zero moves, the differences stay --------------------------
  const zeroRow = (T: number, P: number): JSX.Element => (
    <Table.Tr key={`${T}-${P}`}>
      <Table.Td>{T} K, {P} bar</Table.Td>
      <Table.Td>{fmt(hEng(T, P), 3)}</Table.Td>
      <Table.Td>{fmt(hEng(T, P) !== null ? (hEng(T, P) as number) - zero : null, 3)}</Table.Td>
    </Table.Tr>
  );
  const example5 = (
    <Example n={5} title="Shift of the zero and the differences between states">
      <OriginMark of="engine" run={live} note="H_real of the engine at the states listed, measured from 300 K and 1 bar" />
      <OriginMark of="assumption" set={["the zero of the enthalpy"]} />
      <OriginMark of="page" arithmetic="shown = [H_real(T, P) − H_real(300 K, 1 bar)] / 1000 + zero, in kJ/mol; the difference is shown minus shown" />
      {engine.complete ? (
        <>
          <Table.ScrollContainer minWidth={420}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-zero="">
              <Table.Thead><Table.Tr>
                <Table.Th>state</Table.Th><Table.Th>h with the zero set by the control, kJ/mol</Table.Th>
                <Table.Th>h measured from 300 K and 1 bar, kJ/mol</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {zeroRow(300, 1)}{zeroRow(1000, 1)}{zeroRow(300, 1000)}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm">
            Difference between the states 300 K, 1 bar and 1000 K, 1 bar: {fmt((hEng(1000, 1) ?? NaN) - (hEng(300, 1) ?? NaN), 3)} kJ/mol
            with the zero at {fmt(zero, 1)} kJ/mol, and {fmt(dE(300, 1, 1000, 1), 3)} kJ/mol with the zero at
            the state 300 K, 1 bar.  The two are one number.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it ----------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: STANDARD_STATE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "enthalpy-against-t-p", title: STANDARD_STATE_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(example1)] },
    section("pressure-correction", 2, bench(example2)),
    section("standard-state", 3, bench(example3)),
    section("standard-properties", 4),
    section("real-state", 5, bench(example4)),
    section("zero-of-enthalpy", 6, bench(example5)),
    section("engine-datum", 7),
    section("reaction-enthalpy-temperature", 8),
    section("gibbs-equilibrium", 9),
    section("equilibrium-constant", 10),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Enthalpy, standard state and equilibrium",
    question: STANDARD_STATE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Hydrogen, SRK: h(1000 K, 1 bar) − h(300 K, 1 bar) = {fmt(dE(300, 1, 1000, 1), 2)} kJ/mol;
          h(300 K, 1000 bar) − h(300 K, 1 bar) = {fmt(dE(300, 1, 300, 1000), 2)} kJ/mol.
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ),
    steps: STANDARD_STATE_STEPS, quiz: STANDARD_STATE_QUIZ, limits: STANDARD_STATE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="standard-state" doc={doc} alerts={alerts} />;
}

export default StandardStateTool;

export {
  STANDARD_STATE_LIMITS, STANDARD_STATE_OPENING, STANDARD_STATE_QUIZ, STANDARD_STATE_STEPS,
};
