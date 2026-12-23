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
  PoolFireTool -- the EduTool `pool-fire`, a handbook chapter (C535 rollout,
  2026-12-06; first written as DEV.md 4c C83, commissioned by Vitor
  2026-10-17), on the "Process safety" shelf beside the overpressure chapter.

  The figure (flux against distance, both receiver models, the thresholds and
  the layout case's two separations) and its controls follow the opening
  paragraph.  Each section is titled by its quantity and carries its worked
  example, computed at the controls: the heat of combustion, the burning rate
  and its calibration, the heat release, the flame height against
  measurement, the emissive power, the fluxes at the receiver, the distance
  to each threshold, the layout case.

  NO ENGINE RUN.  Every substance property is read from the catalogue record
  the engine reads (case/catalogue.ts rawRecordFor); the fire is the chapter's
  own arithmetic (poolFire.ts), on the overpressure.ts precedent.  The engine
  has no fire-radiation model, and the chapter says so.

  THE CHART COLOURS.  Point source and solid flame take the first two series
  colours of the app's plot kit (cyan and amber, PLOT_COLORS.series); every
  trace is also NAMED in the legend and drawn with its own dash, and the
  thresholds are grey dotted lines labelled with their value and source,
  because colour alone is not identity.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Box, Group, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { rawRecordFor } from "../../case/catalogue.js";
import { tutorialByName } from "../../cases/tutorials.js";
import { Plot, PLOT_COLORS, darkLayout } from "../plotting/plotly.js";
import { KnobField, KnobNumber, PanelNote } from "./knobPanel.js";
import { Tex } from "./lessonStep.js";
import {
  AMBIENT_T_K, FUEL_PLANT, LAYOUT_CASE, MEASURED, POOL_FUELS, THRESHOLDS,
  USBM_TABLE21, HESKESTAD_RANGE, burgessMinf, burningFlux, distanceTo, flameViewFactor,
  formationEnthalpy, fuelFromRecord, gasificationHeat, heatRelease, heskestadGroup,
  heskestadHeight, NOT_A_BOUNDARY, exposureSentence, kBetaFromMeasurement, lhvVapour,
  liquidDensity, perKg, poolFire, readSeparation, regressionToFlux, thomasHeight,
  airDensity, watsonHvap,
  type FlameHeightModel, type FuelRecord, type PoolFuel, type Products,
  type SepModel,
} from "./poolFire.js";
import { POOL_LIMITS, POOL_OPENING, POOL_QUIZ, POOL_SOURCES, POOL_STEPS } from "./poolFireLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { setActiveMethodTool } from "./registry.js";
import { OriginMark, type OriginKind } from "./origin.js";

const HUE_POINT = PLOT_COLORS.series[0]!;
const HUE_SOLID = PLOT_COLORS.series[1]!;
const HUE_LINE = PLOT_COLORS.axis;

/** The net heat of combustion of methanol vapour in US Bureau of Mines Bulletin 680, Appendix A,
 *  159 kcal/mol (net, 25 C, gaseous combustion), as a source figure for Example 1. */
const USBM_METHANOL_KCAL_MOL = 159;
const KCAL_J = 4184;

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";
const kW = (w: number | null | undefined, d = 2): string =>
  typeof w === "number" ? fx(w / 1000, d) : "—";

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;

const GRID = "var(--mantine-color-default-border)";

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
}

/** A worked example, headed "Example n", standing where its quantity is defined.  Its numbers are
 *  the chapter's arithmetic at the controls (and the catalogue's records), and the mark says so. */
function Example({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[]; originNote: string;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n} style={{ border: `1px solid ${GRID}`, borderRadius: 6, minWidth: 0 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box my={4}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={8}>{children}</Stack>
    </Box>
  );
}

// ---- The catalogue, read once ------------------------------------------------

interface Catalogue {
  fuels: Partial<Record<PoolFuel, FuelRecord>>;
  products: Products | null;
  M_air: number;
  err: string | null;
}

function readCatalogue(): Catalogue {
  try {
    const body = (n: string): string => {
      const b = rawRecordFor(n);
      if (!b) throw new Error(`the catalogue has no record '${n}'`);
      return b;
    };
    const fuels: Partial<Record<PoolFuel, FuelRecord>> = {};
    for (const f of POOL_FUELS) fuels[f] = fuelFromRecord(body(f));
    const products: Products = {
      dHf_CO2: formationEnthalpy(body("CO2")),
      dHf_H2O: formationEnthalpy(body("water")),
      dHf_O2: formationEnthalpy(body("O2")),
    };
    const m = /^\s*MW\s+([0-9.eE+-]+)\s*;/m.exec(body("air"));
    if (!m) throw new Error("the air record declares no MW");
    return { fuels, products, M_air: Number(m[1]), err: null };
  } catch (e) {
    return { fuels: {}, products: null, M_air: NaN, err: String(e) };
  }
}

/** The calibrated k-beta of a fuel: the curve through its FIRST measurement. */
function calibration(f: FuelRecord, p: Products, fuel: PoolFuel) {
  const dHc = perKg(lhvVapour(f, p) - watsonHvap(f, AMBIENT_T_K), f.MW);
  const dHg = gasificationHeat(f);
  const mInf = burgessMinf(dHc, dHg);
  const cal = MEASURED[fuel][0]!;
  const kBeta = kBetaFromMeasurement(mInf, cal.m_kg_m2s, cal.D_m);
  return { dHc, dHg, mInf, kBeta, cal };
}

type ReadModel = "point" | "solid";

// ---- Example 1: the heat of combustion -----------------------------------------------

function CombustionExample({ cat, fuel }: { cat: Catalogue; fuel: PoolFuel }): JSX.Element {
  const f = cat.fuels[fuel];
  const p = cat.products;
  if (!f || !p) return <></>;
  const vap = lhvVapour(f, p);
  const hv = watsonHvap(f, AMBIENT_T_K);
  const liq = vap - hv;
  const ox = f.C + f.H / 4 - f.O / 2;
  const usbm = USBM_METHANOL_KCAL_MOL * KCAL_J;
  return (
    <Example n={1} title={`Heat of combustion of ${fuel} from its catalogue record`} origin={["page", "reference"]}
      originNote="the catalogue's cited records, with the arithmetic of the section on heat of combustion; no engine run">
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>from</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>formula; a, b, c</Table.Td><Table.Td>{f.formula}; {f.C}, {f.H}, {f.O}</Table.Td><Table.Td>record</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>O2 per mole of fuel</Table.Td><Table.Td>{fx(ox, 2)}</Table.Td><Table.Td><Tex mode="inline" src={"a + \\frac{b}{4} - \\frac{c}{2}"} /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>ΔH_f of the fuel, ideal gas [kJ/mol]</Table.Td><Table.Td>{fx(f.dHf / 1000, 3)}</Table.Td><Table.Td>record</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>ΔH_f of CO2 / H2O(g) / O2 [kJ/mol]</Table.Td><Table.Td>{fx(p.dHf_CO2 / 1000, 3)} / {fx(p.dHf_H2O / 1000, 3)} / {fx(p.dHf_O2 / 1000, 1)}</Table.Td><Table.Td>records</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>lower heating value of the vapour [kJ/mol]</Table.Td><Table.Td>{fx(vap / 1000, 2)}</Table.Td><Table.Td>Hess</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>latent heat at 298.15 K [kJ/mol]</Table.Td><Table.Td>{fx(hv / 1000, 2)}</Table.Td><Table.Td>Watson from Tb = {fx(f.Tb, 2)} K, Tc = {fx(f.Tc, 2)} K, ΔH_v,b = {fx(f.HvapTb / 1000, 2)} kJ/mol</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>lower heating value of the liquid [kJ/mol]</Table.Td><Table.Td>{fx(liq / 1000, 2)}</Table.Td><Table.Td>vapour minus latent heat</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Δh_c [MJ/kg]</Table.Td><Table.Td>{fx(perKg(liq, f.MW) / 1e6, 3)}</Table.Td><Table.Td>divided by M = {fx(f.MW, 3)} g/mol</Table.Td></Table.Tr>
          {fuel === "methanol" && (
            <Table.Tr>
              <Table.Td>vapour, Bureau of Mines Bulletin 680 [kJ/mol]</Table.Td>
              <Table.Td>{fx(usbm / 1000, 2)}</Table.Td>
              <Table.Td>{USBM_METHANOL_KCAL_MOL} kcal/mol; the catalogue route is {fx(100 * (vap - usbm) / usbm, 1)} % from it</Table.Td>
            </Table.Tr>
          )}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        {fuel} is one of the components of the case tutorials/{FUEL_PLANT[fuel]}.
      </PanelNote>
    </Example>
  );
}

// ---- Example 2: the burning rate and its calibration ----------------------------------------

function BurningRateExample({ cat, fuel }: { cat: Catalogue; fuel: PoolFuel }): JSX.Element {
  const f = cat.fuels[fuel];
  const p = cat.products;
  if (!f || !p) return <></>;
  const c = calibration(f, p, fuel);
  const rho = liquidDensity(f);
  const usbm = USBM_TABLE21[fuel];
  return (
    <Example n={2} title={`Burning rate of ${fuel}: correlation, calibration and check`} origin={["page", "reference"]}
      originNote="the correlation calibrated in this chapter against the cited NIST measurements">
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>from</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>Δh_g, heat to gasify [MJ/kg]</Table.Td><Table.Td>{fx(c.dHg / 1e6, 4)}</Table.Td><Table.Td>record: <Tex mode="inline" src={"\\Delta H_{\\mathrm{v,b}} + C_{p,\\mathrm{L}}\\,(T_\\mathrm{b} - 298.15\\ \\mathrm{K})"} />, C_p,L = {fx(f.CpLiq, 1)} J/(mol K)</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>ṁ″_∞, Burgess [g/(m2 s)]</Table.Td><Table.Td>{fx(c.mInf * 1000, 2)}</Table.Td><Table.Td><Tex mode="inline" src={"0.001\\,\\Delta h_\\mathrm{c}/\\Delta h_\\mathrm{g}"} /></Table.Td></Table.Tr>
          {usbm && (
            <Table.Tr><Table.Td>ṁ″_∞, Bureau of Mines Bulletin 680 [g/(m2 s)]</Table.Td><Table.Td>{fx(regressionToFlux(usbm.v_cm_min, rho) * 1000, 2)}</Table.Td><Table.Td>{usbm.v_cm_min} cm/min × ρ_L = {fx(rho, 1)} kg/m3 (record)</Table.Td></Table.Tr>
          )}
          <Table.Tr><Table.Td>calibration: measured at D = {c.cal.D_m} m [g/(m2 s)]</Table.Td><Table.Td>{fx(c.cal.m_kg_m2s * 1000, 2)}</Table.Td><Table.Td>NIST TN 2082</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>k β through the measurement [1/m]</Table.Td><Table.Td>{fx(c.kBeta, 3)}</Table.Td><Table.Td>the exponential, inverted</Table.Td></Table.Tr>
          {MEASURED[fuel].slice(1).map((m) => (
            <Table.Tr key={m.D_m}>
              <Table.Td>check at D = {m.D_m} m: predicted / measured [g/(m2 s)]</Table.Td>
              <Table.Td>{fx(burningFlux(c.mInf, c.kBeta, m.D_m) * 1000, 2)} / {fx(m.m_kg_m2s * 1000, 2)}</Table.Td>
              <Table.Td>NIST TN 2083, outside the calibration</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        {MEASURED[fuel].length > 1
          ? "The calibration uses the 30 cm pan only; the 1 m row is a measurement the curve was not fitted to."
          : `One public-domain measurement of ${fuel} was found, so its curve is calibrated and checked against no larger pan (see Limits).`}
      </PanelNote>
    </Example>
  );
}

// ---- Example 3: heat release; Example 4: flame height; Example 5: emissive power ------------------

function HeatReleaseExample({ cat, fuel, D, fireQ }: {
  cat: Catalogue; fuel: PoolFuel; D: number; fireQ: number | null;
}): JSX.Element {
  const f = cat.fuels[fuel];
  const p = cat.products;
  if (!f || !p) return <></>;
  const c = calibration(f, p, fuel);
  return (
    <Example n={3} title={`Heat release of ${fuel} pools`} origin={["page", "reference", "assumption"]}
      originNote="the calibrated burning flux and the heat of combustion of Examples 1 and 2; the pool diameter is the control's">
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>pool</Table.Th><Table.Th>ṁ″ [g/(m2 s)]</Table.Th><Table.Th>Q [kW]</Table.Th><Table.Th>from</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {MEASURED[fuel].map((m) => (
            <Table.Tr key={m.D_m}>
              <Table.Td>NIST pan, D = {m.D_m} m</Table.Td>
              <Table.Td>{fx(burningFlux(c.mInf, c.kBeta, m.D_m) * 1000, 2)}</Table.Td>
              <Table.Td>{kW(heatRelease(burningFlux(c.mInf, c.kBeta, m.D_m), m.D_m, c.dHc), 1)}</Table.Td>
              <Table.Td>calibrated curve{m.D_m === 1 && fuel === "methanol" ? "; NIST measured 256 kW by calorimetry" : ""}</Table.Td>
            </Table.Tr>
          ))}
          <Table.Tr>
            <Table.Td>declared pool, D = {fx(D, 2)} m</Table.Td>
            <Table.Td>{fireQ === null ? "—" : fx(burningFlux(c.mInf, c.kBeta, D) * 1000, 2)}</Table.Td>
            <Table.Td>{kW(fireQ, 1)}</Table.Td>
            <Table.Td>the figure's controls</Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </PanTable>
    </Example>
  );
}

function FlameExample({ cat, fuel }: { cat: Catalogue; fuel: PoolFuel }): JSX.Element {
  const f = cat.fuels[fuel];
  const p = cat.products;
  if (!f || !p) return <></>;
  const c = calibration(f, p, fuel);
  const rhoA = airDensity(cat.M_air);
  return (
    <Example n={4} title={`Flame heights of ${fuel} pans against the measured ones`} origin={["page", "reference"]}
      originNote="the two correlations of this chapter against NIST's measured heights">
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>pan D [m]</Table.Th><Table.Th>ṁ″ [g/(m2 s)]</Table.Th><Table.Th>Q [kW]</Table.Th><Table.Th>Thomas L [m]</Table.Th><Table.Th>Heskestad L [m]</Table.Th><Table.Th>measured L ± spread [m]</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {MEASURED[fuel].map((m) => {
            const mm = burningFlux(c.mInf, c.kBeta, m.D_m);
            const Q = heatRelease(mm, m.D_m, c.dHc);
            return (
              <Table.Tr key={m.D_m}>
                <Table.Td>{m.D_m}</Table.Td>
                <Table.Td>{fx(mm * 1000, 2)}</Table.Td>
                <Table.Td>{kW(Q, 1)}</Table.Td>
                <Table.Td>{fx(thomasHeight(mm, m.D_m, rhoA), 2)}</Table.Td>
                <Table.Td>{fx(heskestadHeight(Q, m.D_m), 2)}</Table.Td>
                <Table.Td>{fx(m.L_m, 3)} ± {fx(m.L_sd_m, 3)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        The burning flux is the calibrated curve of Example 2; the measured heights are NIST&apos;s
        (TN 2082 Table 1 at 30 cm, TN 2083 at 1 m); air at 298.15 K and 1 atm, ρ_a = {fx(rhoA, 4)} kg/m3
        from the air record&apos;s molar mass.
      </PanelNote>
    </Example>
  );
}

// ---- The chapter -------------------------------------------------------------------------------

export function PoolFireTool(): JSX.Element {
  const cat = useMemo(readCatalogue, []);
  const [fuel, setFuel] = useState<PoolFuel>("methanol");
  const f = cat.fuels[fuel];
  const p = cat.products;
  const ok = cat.err === null && !!f && !!p;

  const [D, setD] = useState(5);
  const [z, setZ] = useState(1.5);
  const [sR, setSR] = useState(30);
  const [flame, setFlame] = useState<FlameHeightModel>("heskestad");
  const [sep, setSep] = useState<SepModel>("energy");
  const [read, setRead] = useState<ReadModel>("solid");
  //  k-beta and chi_r take the control's value once moved; null means the calibrated / measured
  //  value of the current fuel.
  const [kbUser, setKb] = useState<number | null>(null);
  const [chiUser, setChi] = useState<number | null>(null);

  const cal = useMemo(() => (ok ? calibration(f!, p!, fuel) : null), [ok, f, p, fuel]);
  const defaultChi = MEASURED[fuel][MEASURED[fuel].length - 1]!.chi_r ?? 0.2;
  const kBeta = kbUser ?? cal?.kBeta ?? 1;
  const chiR = chiUser ?? defaultChi;

  const fire = useMemo(() => (ok ? poolFire({
    fuel: f!, products: p!, M_air: cat.M_air, D, kBeta, chiR, flame, sep, z, tau: 1,
  }) : null), [ok, f, p, cat.M_air, D, kBeta, chiR, flame, sep, z]);
  const R = D / 2;
  const valid = fire !== null && Number.isFinite(fire.L) && fire.L > 0;
  const hg = fire ? heskestadGroup(fire.Q, D) : NaN;
  const hgInside = hg >= HESKESTAD_RANGE[0] && hg <= HESKESTAD_RANGE[1];
  //  The largest pan this fuel was MEASURED on (the calibration's reach).
  const maxPan = Math.max(...MEASURED[fuel].map((m) => m.D_m));
  const pastMeasured = D > maxPan * 1.0001;

  const layoutRaw = tutorialByName(LAYOUT_CASE)?.files.rawFiles?.["system/layoutDict"];
  const sepTable = useMemo(() => {
    try { return layoutRaw ? readSeparation(layoutRaw) : null; } catch { return null; }
  }, [layoutRaw]);
  const pairs = (sepTable?.rules ?? []).filter((r) =>
    (r.a === "vessel" && r.b === "vessel") || (r.a === "building" && r.b === "vessel"));

  const dist = useMemo(() => THRESHOLDS.map((t) => ({
    t,
    point: valid ? distanceTo(fire!.qPoint, t.q, R) : null,
    solid: valid ? distanceTo(fire!.qSolid, t.q, R) : null,
  })), [valid, fire, R]);
  const edge = (x: number | null): string => (x === null ? "not reached" : fx(x - R, 1));

  const plot = useMemo(() => {
    if (!valid || !fire) return null;
    const far = Math.max(200, ...dist.map((d) => (d.point ?? 0) - R).map((v) => 2 * v));
    const n = 220;
    const s: number[] = [];
    for (let i = 0; i < n; i++) s.push(0.05 * Math.pow(far / 0.05, i / (n - 1)));
    const yP = s.map((v) => fire.qPoint(R + v) / 1000);
    const yS = s.map((v) => fire.qSolid(R + v) / 1000);
    const bold = (m: ReadModel) => (read === m ? 3 : 1.5);
    const traces: object[] = [
      { x: s, y: yP, type: "scatter", mode: "lines", name: "point source",
        line: { color: HUE_POINT, width: bold("point"), dash: "dash" } },
      { x: s, y: yS, type: "scatter", mode: "lines", name: "solid flame",
        line: { color: HUE_SOLID, width: bold("solid") } },
    ];
    const shapes: object[] = THRESHOLDS.map((t) => ({
      type: "line", xref: "paper", x0: 0, x1: 1, y0: t.q / 1000, y1: t.q / 1000,
      line: { color: HUE_LINE, width: 1, dash: "dot" },
    }));
    //  4.18 and 5 kW/m2 are close on a log axis: the lower of the pair is
    //  labelled under its line, and so is 1.42, whose label would meet that one;
    //  every other one is labelled above its line.
    const annotations: object[] = THRESHOLDS.map((t) => ({
      xref: "paper", x: 1, xanchor: "right", y: Math.log10(t.q / 1000),
      yanchor: t.id === "usbm-pain" || t.id === "hud-people" ? "top" : "bottom", text: t.label, showarrow: false,
      font: { size: 10, color: HUE_LINE },
    }));
    for (const r of pairs) {
      shapes.push({ type: "line", yref: "paper", y0: 0, y1: 1, x0: r.distance_m,
        x1: r.distance_m, line: { color: HUE_LINE, width: 1, dash: "dashdot" } });
      annotations.push({ yref: "paper", y: 0.02, x: Math.log10(r.distance_m),
        xanchor: "left", text: ` ${r.a}–${r.b} ${r.distance_m} m`,
        showarrow: false, font: { size: 10, color: HUE_LINE } });
    }
    return { traces, shapes, annotations };
  }, [valid, fire, R, read, pairs, dist]);

  const qAt = (sEdge: number) => ({
    point: fire ? fire.qPoint(R + sEdge) : NaN, solid: fire ? fire.qSolid(R + sEdge) : NaN,
  });
  const here = qAt(sR);
  const readName = read === "point" ? "point source" : "solid flame";
  const passes = (q: number) => THRESHOLDS.filter((t) => q > t.q).map((t) => t.label);
  const qHere = read === "point" ? here.point : here.solid;
  const ratioFar = valid && fire ? fire.qSolid(R + 1000 * D) / fire.qPoint(R + 1000 * D) : NaN;

  // ---- the figure and its controls ----
  const figure = ok && fire ? (
    <Box>
      <OriginMark of={["page", "reference", "assumption"]}
        note="this chapter's arithmetic on the catalogue's records and the declared pool, receiver and exposure; no engine run" />
      {!valid && (
        <Alert color="orange" variant="light" mt={8} title="No flame height">
          Heskestad&apos;s height is not positive for this pool: its −1.02 D term exceeds the first on a
          fire this weak for its size.  Thomas&apos;s correlation or a smaller pool gives a positive
          height.
        </Alert>
      )}
      {/*  SLIDER EXTREMES SAY WHERE THE MODEL STOPS (DEV.md 4c C112, point 17).  The diameter
          control runs to 60 m; the measurements every default here is calibrated on are pans of 0.3
          and 1 m, and Heskestad's height was tested over a stated range of his group.  Past either,
          the curve is still drawn, as the same arithmetic, and the text beside it says that it is an
          extrapolation.  */}
      {valid && (pastMeasured || (flame === "heskestad" && !hgInside)) && (
        <Alert color="yellow" variant="light" mt={8}
          title="Outside what the model was measured on">
          {flame === "heskestad" && !hgInside && (
            <Text size="sm">
              Heskestad&apos;s group is {fx(hg, 1)} <Tex mode="inline" src={"\\mathrm{kW}^{2/5}/\\mathrm{m}"} />, outside
              the {HESKESTAD_RANGE[0]}–{HESKESTAD_RANGE[1]} his flame height was
              tested on: the height, and every flux the solid flame draws
              from it, is an extrapolation.
            </Text>
          )}
          {pastMeasured && (
            <Text size="sm" mt={4}>
              A {fx(D, 1)} m pool is larger than the largest {fuel} pan
              measured here ({fx(maxPan, 2)} m): the burning rate and the
              radiative fraction are carried from those pans, and a large
              sooty fire radiates a smaller fraction as smoke hides the flame
              (the limit on the radiative fraction).  The curve is an order of
              magnitude, not a result.
            </Text>
          )}
        </Alert>
      )}
      {plot && (
        <Box mt={10} style={{ width: "100%", height: 420 }}>
          <Plot data={plot.traces}
            layout={{
              ...darkLayout,
              title: { text: `Radiant flux from a ${fx(D, 1)} m ${fuel} pool, receiver ${fx(z, 1)} m up`,
                font: { ...darkLayout.font, size: 14 } },
              xaxis: { ...darkLayout.xaxis, type: "log",
                title: { text: "distance from the pool edge  [m]" } },
              yaxis: { ...darkLayout.yaxis, type: "log",
                title: { text: "q  [kW/m2]" } },
              shapes: plot.shapes, annotations: plot.annotations,
              legend: { ...darkLayout.legend, orientation: "h", y: -0.25 },
              margin: { ...darkLayout.margin, b: 110 },
            }}
            useResizeHandler style={{ width: "100%", height: "100%" }} />
        </Box>
      )}
      {plot && (
        <Text size="xs" c="dimmed" mt={4}>
          Each dotted line is a flux.  For a person, harm follows a dose, the
          flux and how long it lasts, so where a curve crosses a line is not
          a boundary between safe and harmed; the threshold table gives the
          exposure each source attaches, and the building line concerns no
          person.
        </Text>
      )}
    </Box>
  ) : (
    <Alert color="red" variant="light" title="The catalogue could not be read">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{cat.err ?? "a fuel record is absent"}</Text>
    </Alert>
  );

  const controls = ok ? (
    <Box>
      <Box style={KNOB_GRID}>
        <KnobField label="fuel">
          <SegmentedControl size="xs" fullWidth value={fuel}
            data={POOL_FUELS.map((x) => ({ value: x, label: x }))}
            onChange={(v) => { setKb(null); setChi(null); setFuel(v as PoolFuel); }} />
        </KnobField>
        <KnobNumber label="pool diameter D [m]" value={D} min={0.3} max={60}
          step={0.5} decimals={2} onChange={setD} />
        <KnobNumber label="receiver distance from the pool edge [m]" value={sR}
          min={0.5} max={500} step={1} decimals={1} onChange={setSR} />
        <KnobNumber label="receiver height z [m]" value={z} min={0} max={30}
          step={0.5} decimals={1} onChange={setZ} />
        <KnobField label="flame height">
          <SegmentedControl size="xs" fullWidth value={flame}
            data={[{ value: "heskestad", label: "Heskestad" },
                   { value: "thomas", label: "Thomas" }]}
            onChange={(v) => setFlame(v as FlameHeightModel)} />
        </KnobField>
        <KnobField label="emissive power">
          <SegmentedControl size="xs" fullWidth value={sep}
            data={[{ value: "energy", label: "energy (χ_r)" },
                   { value: "mudan", label: "Mudan & Croce" }]}
            onChange={(v) => setSep(v as SepModel)} />
        </KnobField>
        <KnobNumber label="radiative fraction χ_r" value={chiR} min={0.05}
          max={0.6} step={0.01} decimals={3} onChange={setChi} />
        <KnobNumber label="k β [1/m] (calibrated by default)" value={kBeta}
          min={0.1} max={20} step={0.1} decimals={3} onChange={setKb} />
        <KnobField label="model read at the receiver">
          <SegmentedControl size="xs" fullWidth value={read}
            data={[{ value: "solid", label: "solid flame" },
                   { value: "point", label: "point source" }]}
            onChange={(v) => setRead(v as ReadModel)} />
        </KnobField>
      </Box>
      <PanelNote>
        k β starts at the value calibrated on the NIST 30 cm pan and χ_r at the value measured on the
        largest NIST pan of the fuel; a value set by hand is kept until the fuel changes.  τ = 1.  The
        pool stands where a vessel of the layout case stands.
      </PanelNote>
    </Box>
  ) : null;

  // ---- the examples of the sections after the heat release ----
  const example5 = ok && fire ? (
    <Example n={5} title="Emissive power of the declared flame by the two routes" origin={["page", "assumption"]}
      originNote="the energy balance and Mudan and Croce's correlation, evaluated by this chapter at the controls">
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>flame height L, Thomas / Heskestad [m]</Table.Td><Table.Td>{fx(fire.L_thomas, 2)} / {fx(fire.L_heskestad, 2)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Heskestad&apos;s group <Tex mode="inline" src={"Q^{2/5}/D"} /> [<Tex mode="inline" src={"\\mathrm{kW}^{2/5}/\\mathrm{m}"} />]</Table.Td>
            <Table.Td>{fx(hg, 1)}, {hgInside ? "inside" : "outside"} the tested {HESKESTAD_RANGE[0]}–{HESKESTAD_RANGE[1]}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>E, energy balance with χ_r = {fx(chiR, 3)} [kW/m2]</Table.Td><Table.Td>{kW(fire.E_energy, 1)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>E, Mudan and Croce [kW/m2]</Table.Td><Table.Td>{kW(fire.E_mudan, 1)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>radiative fraction the emissive power in use implies, χ_E</Table.Td><Table.Td>{fx(fire.chiImplied, 3)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        The emissive power in use is the one the control &quot;emissive power&quot; selects.  Mudan and
        Croce&apos;s scope is sooty hydrocarbon flames; for a methanol flame it is outside its scope.
      </PanelNote>
    </Example>
  ) : null;

  const example6 = ok && fire ? (
    <Example n={6} title="Fluxes at the receiver by the two models, and their ratio" origin={["page", "assumption"]}
      originNote="the point-source and solid-flame arithmetic of this chapter at the declared pool and receiver">
      <Text size="sm">
        The receiver stands {fx(sR, 1)} m from the pool edge and {fx(z, 1)} m up.  The view factor of
        the solid flame is F = {fx(valid ? flameViewFactor(R + sR, D, fire.L, z) : NaN, 4)}.  The {readName} gives{" "}
        <b>{kW(qHere)} kW/m2</b>; the {read === "point" ? "solid flame" : "point source"} gives{" "}
        {kW(read === "point" ? here.solid : here.point)} kW/m2.
      </Text>
      <Text size="sm">
        At the flame&apos;s surface, half way up, the energy route gives q_point/q_solid = L/D
        = {fx(valid ? fire.L / D : NaN, 3)}.  A thousand diameters away the ratio q_solid/q_point
        is {fx(ratioFar, 3)}, against <Tex mode="inline" src={"\\frac{4}{\\pi}\\,\\chi_E/\\chi_\\mathrm{r}"} /> = {fx(4 / Math.PI * fire.chiImplied / chiR, 3)}.
      </Text>
    </Example>
  ) : null;

  const example7 = ok && fire ? (
    <Example n={7} title="Distance from the pool edge to each threshold, and the receiver's exposure" origin={["page", "reference", "assumption"]}
      originNote="the declared pool's two models solved against the cited thresholds; no engine run">
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>threshold</Table.Th><Table.Th>for, and the exposure its source attaches</Table.Th><Table.Th>point source: distance from the edge [m]</Table.Th><Table.Th>solid flame: distance from the edge [m]</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {dist.map((d) => (
            <Table.Tr key={d.t.id}>
              <Table.Td>{d.t.label}</Table.Td>
              <Table.Td>{d.t.target}: {d.t.exposure}</Table.Td>
              <Table.Td>{edge(d.point)}</Table.Td>
              <Table.Td>{edge(d.solid)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        At the receiver, {fx(sR, 1)} m from the pool edge and {fx(z, 1)} m up, the {readName} gives{" "}
        <b>{kW(qHere)} kW/m2</b>.
        {" "}{passes(qHere).length
          ? `That is above: ${passes(qHere).join("; ")}.`
          : "That is below every threshold of the table."}
        {" "}{exposureSentence(qHere)}
      </Text>
      <Text size="xs" c="dimmed">
        {NOT_A_BOUNDARY}
      </Text>
    </Example>
  ) : null;

  const example8 = ok && fire && sepTable && pairs.length > 0 ? (
    <Example n={8} title="Flux at the distances the layout case declares" origin={["page", "reference", "assumption"]}
      originNote="the declared pool's fluxes at the separation table read from the case's own file">
      <Text size="sm">
        tutorials/{LAYOUT_CASE} declares{" "}
        {pairs.map((r, i) => {
          const q = qAt(r.distance_m);
          return (
            <span key={`${r.a}${r.b}`}>
              {i > 0 ? "; and " : ""}{r.distance_m} m between kinds {r.a} and {r.b},
              at which the declared pool gives {kW(q.solid)} kW/m2 by the solid flame
              and {kW(q.point)} by the point source
            </span>
          );
        })}
        {" "}(measured {sepTable.measure}, as an author-set assumption: the
        file states {sepTable.source}).
      </Text>
    </Example>
  ) : null;

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => POOL_STEPS.find((s) => s.n === n)!.title;
  const step = (n: number): Piece => ({ kind: "step", n });
  const blocks: LessonBlock[] = [
    //  The figure and its controls stand before the section's text: its top is on the first screen.
    { id: "radiant-flux", title: title(1), pieces: [bench(figure), bench(controls), step(1)] },
    { id: "heat-of-combustion", title: title(2),
      pieces: [step(2), bench(<CombustionExample cat={cat} fuel={fuel} />)] },
    { id: "burning-rate", title: title(3),
      pieces: [step(3), bench(<BurningRateExample cat={cat} fuel={fuel} />)] },
    { id: "heat-release", title: title(4),
      pieces: [step(4), bench(<HeatReleaseExample cat={cat} fuel={fuel} D={D} fireQ={fire ? fire.Q : null} />)] },
    { id: "flame-height", title: title(5),
      pieces: [step(5), bench(<FlameExample cat={cat} fuel={fuel} />)] },
    { id: "emissive-power", title: title(6), pieces: [step(6), bench(example5)] },
    { id: "point-source", title: title(7), pieces: [step(7)] },
    { id: "solid-flame", title: title(8), pieces: [step(8)] },
    { id: "transmissivity", title: title(9), pieces: [step(9)] },
    { id: "model-comparison", title: title(10), pieces: [step(10), bench(example6)] },
    { id: "thresholds", title: title(11), pieces: [step(11), bench(example7)] },
    { id: "layout-case", title: title(12),
      pieces: [step(12), bench(example8),
        bench(
          <Text size="sm">
            The{" "}
            <Anchor component="button" type="button" onClick={() => setActiveMethodTool("plant-layout")}>
              plant-layout chapter
            </Anchor>{" "}
            declares and checks a separation table.  The overpressure chapter treats the same fire seen
            from inside the vessel it heats: the heat into a wetted wall and the relief valve that
            vents what boils (see{" "}
            <Anchor component="button" type="button" onClick={() => setActiveMethodTool("overpressure")}>
              Designing for overpressure
            </Anchor>).
          </Text>,
        )] },
    { id: "scope", title: title(13), pieces: [step(13)] },
    { id: "sources", title: "Sources, how each was reached, and its licence",
      pieces: [bench(
        <Box>
          {POOL_SOURCES.map((s) => (
            <Box key={s.id} mt={6}>
              <Text size="sm">{s.cite}</Text>
              <Text size="xs" c="dimmed">{s.used}</Text>
            </Box>
          ))}
        </Box>,
      )] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "The radiation of a pool fire, and the distance it sets",
    question: POOL_OPENING,
    openingNumber: ok && fire && valid ? (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The declared pool: D = {fx(D, 1)} m of {fuel}, Q = {fx(fire.Q / 1e6, 2)} MW, flame height{" "}
          {fx(fire.L, 2)} m; the {readName} gives {kW(qHere)} kW/m2 at {fx(sR, 1)} m from the edge.
        </Text>
        <OriginMark of="page" arithmetic="the chapter's burning-rate, flame-height and receiver arithmetic on the catalogue's records" />
      </Group>
    ) : undefined,
    steps: POOL_STEPS, quiz: POOL_QUIZ, limits: POOL_LIMITS,
    blocks,
  };
  const alerts = (
    <Alert color="gray" variant="light" title="Engine coverage">
      <Text size="sm">
        The engine contains no fire-radiation model.  Every number of this chapter is computed in the
        browser from the formulas written in it and from the catalogue records the engine reads; the
        engine&apos;s own Watson rule for the latent heat is written in the form the engine uses.
      </Text>
    </Alert>
  );
  return <LessonDocument tool="pool-fire" doc={doc} alerts={alerts} />;
}
